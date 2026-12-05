package Plugins::MallardHelper::ApiSettings;

# THE APP'S SETTINGS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET /mallard/api/settings/home-rows    POST { rows } (answered with what was STORED, repaired)
#   GET /mallard/api/settings/features     every opt-in feature, and whether any album is merged (the side menu)
#   GET /mallard/api/settings/shelf        POST { enabled: true|false }
#   GET /mallard/api/settings/share-card   POST { review?, genres? } (whether the card carries the review, its genre line)
#   GET /mallard/api/settings/online-rescan POST { per_day: 0|1|3|6 } (Lyrion's online library imported N times a day, item 147)
#   GET /mallard/api/settings/file-tags    POST { on, album: [fields], track: [fields] } (tags read from the music files, item 157)
# Kept in the store's "settings"; every change refused while a server mirrors the store.

use strict;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::OnlineRescan;
use Plugins::MallardHelper::FileTags;

sub routes { ('settings/home-rows' => \&_rows, 'settings/features' => \&_features, 'settings/shelf' => \&_shelf, 'settings/share-card' => \&_card, 'settings/online-rescan' => \&_rescan, 'settings/file-tags' => \&_fileTags) }
sub posts { ('settings/home-rows' => \&_setRows, 'settings/shelf' => \&_setShelf, 'settings/share-card' => \&_setCard, 'settings/online-rescan' => \&_setRescan, 'settings/file-tags' => \&_setFileTags) }

sub _settings { my ($d, $rev) = Plugins::MallardHelper::Store::doc('settings'); (ref $d eq 'HASH' ? $d : {}, $rev) }

# [patch] laid over the stored settings: true, or the 409 answered (a server mirrors, or a newer copy met).
sub _save {
	my ($patch, $done) = @_;
	if (Plugins::MallardHelper::Store::mirrored()) { $done->(409, { error => 'The Mallard server keeps your settings while it runs: change them there', server => \1 }); return 0 }
	my ($s, $rev) = _settings();
	return 1 if defined Plugins::MallardHelper::Store::put('settings', { %$s, %$patch }, $rev);
	$done->(409, { error => 'Your settings changed at the same moment: try again' });
	return 0;
}

sub _rows { $_[1]->(200, { rows => Plugins::MallardHelper::Settings::repairHomeRows((_settings())[0]{homeRows}) }) }

sub _setRows {
	my ($q, $done) = @_;
	my $rows = $q->{rows};
	return $done->(400, { error => 'rows array required' }) unless ref $rows eq 'ARRAY';
	my %known = map { $_ => 1 } @Plugins::MallardHelper::Settings::HOME_ROW_IDS;
	return $done->(400, { error => 'no recognisable rows' }) unless grep { ref $_ eq 'HASH' && defined $_->{id} && !ref $_->{id} && $known{ $_->{id} } } @$rows;
	my $clean = Plugins::MallardHelper::Settings::repairHomeRows($rows);
	_save({ homeRows => $clean }, $done) or return;
	$done->(200, { ok => \1, rows => $clean });
}

sub _merged {
	my ($d) = Plugins::MallardHelper::Store::doc('album-merges');
	my $rows = ref $d eq 'ARRAY' ? $d : ref $d eq 'HASH' && ref $d->{entries} eq 'ARRAY' ? $d->{entries} : [];
	my $ix = Plugins::MallardHelper::Index::current();
	return (0 + grep { ref $_ eq 'HASH' && $_->{id} && ref $_->{parts} eq 'ARRAY' && @{ $_->{parts} } >= 2 } @$rows) + (0 + @{ ($ix && $ix->{autoMerges}) || [] });
}

sub _features { $_[1]->(200, { features => Plugins::MallardHelper::Settings::features((_settings())[0]), merged => (_merged() ? \1 : \0) }) }

sub _shelf { $_[1]->(200, { enabled => Plugins::MallardHelper::Settings::features((_settings())[0])->{shelf} }) }

sub _setShelf {
	my ($q, $done) = @_;
	return $done->(400, { error => 'enabled must be true or false' }) unless Plugins::MallardHelper::Settings::isBool($q->{enabled});
	_save({ shelf => ($q->{enabled} ? \1 : \0) }, $done) or return;
	$done->(200, { ok => \1, enabled => ($q->{enabled} ? \1 : \0) });
}

sub _review { my $v = (_settings())[0]{shareCardReview}; Plugins::MallardHelper::Settings::_isFalse($v) ? \0 : \1 }   # !== false
# the genre line (item 199): off unless switched on (=== true)
sub _genres { my $v = (_settings())[0]{shareCardGenres}; Plugins::MallardHelper::Settings::_isTrue($v) ? \1 : \0 }
sub card { return { review => _review(), genres => _genres() } }
sub _card { $_[1]->(200, card()) }

# { review?, genres? }: either or both, each true or false (lib/sharecardprefs.js)
sub _setCard {
	my ($q, $done) = @_;
	my @keys = grep { exists $q->{$_} && defined $q->{$_} } qw(review genres);
	return $done->(400, { error => 'review or genres must be true or false' }) unless @keys;
	for my $k (@keys) { return $done->(400, { error => "$k must be true or false" }) unless Plugins::MallardHelper::Settings::isBool($q->{$k}) }
	my %patch;
	$patch{shareCardReview} = ($q->{review} ? \1 : \0) if grep { $_ eq 'review' } @keys;
	$patch{shareCardGenres} = ($q->{genres} ? \1 : \0) if grep { $_ eq 'genres' } @keys;
	_save(\%patch, $done) or return;
	$done->(200, { ok => \1, %{ card() } });
}

# How often Lyrion is asked to import the online library: { per_day, choices, usable (its Online Music Library on with
# Qobuz or TIDAL), last (seconds, the last time asked) }.
sub _rescan {
	my $last = Plugins::MallardHelper::OnlineRescan::_prefs()->get('onlineRescanAt');
	$_[1]->(200, { per_day => 0 + Plugins::MallardHelper::OnlineRescan::perDay((_settings())[0]), choices => [ map { 0 + $_ } @Plugins::MallardHelper::OnlineRescan::CHOICES ],
		usable => (Plugins::MallardHelper::OnlineRescan::usable() ? \1 : \0), last => (defined $last && $last =~ /^\d+$/ ? 0 + $last : undef) });
}

sub _setRescan {
	my ($q, $done) = @_;
	my $n = $q->{per_day};
	return $done->(400, { error => 'per_day must be one of ' . join(', ', @Plugins::MallardHelper::OnlineRescan::CHOICES) })
		unless defined $n && !ref $n && "$n" =~ /^\d+$/ && grep { $_ == $n } @Plugins::MallardHelper::OnlineRescan::CHOICES;
	_save({ onlineRescans => 0 + $n }, $done) or return;
	$done->(200, { ok => \1, per_day => 0 + $n });
}

# Tags read from the music files (item 157): { on, album, track (the field names read at each level), defaults, status
# (files, read, albums, tracks, busy, at: what the last look found) }.
sub _fileTagsOut {
	my $s = shift;
	my $st = Plugins::MallardHelper::FileTags::status();
	return { on => (Plugins::MallardHelper::FileTags::enabledIn($s) ? \1 : \0), album => Plugins::MallardHelper::FileTags::albumFields($s),
		track => Plugins::MallardHelper::FileTags::trackFields($s), defaults => { album => [@Plugins::MallardHelper::FileTags::ALBUM], track => [@Plugins::MallardHelper::FileTags::TRACK] },
		status => { files => 0 + ($st->{files} || 0), read => 0 + ($st->{read} || 0), albums => 0 + $st->{albums}, tracks => 0 + $st->{tracks},
			busy => ($st->{busy} ? \1 : \0), at => ($st->{at} ? 0 + $st->{at} : undef) } };
}
sub _fileTags { $_[1]->(200, _fileTagsOut((_settings())[0])) }

sub _setFileTags {
	my ($q, $done) = @_;
	my %patch;
	if (exists $q->{on}) {
		return $done->(400, { error => 'on must be true or false' }) unless Plugins::MallardHelper::Settings::isBool($q->{on});
		$patch{fileTags} = $q->{on} ? \1 : \0;
	}
	for ([ album => 'fileTagsAlbum' ], [ track => 'fileTagsTrack' ]) {
		next unless exists $q->{ $_->[0] };
		return $done->(400, { error => "$_->[0] must be a list of field names" }) unless ref $q->{ $_->[0] } eq 'ARRAY' || (defined $q->{ $_->[0] } && !ref $q->{ $_->[0] });
		$patch{ $_->[1] } = Plugins::MallardHelper::FileTags::names($q->{ $_->[0] });
	}
	return $done->(400, { error => 'on, album or track required' }) unless %patch;
	_save(\%patch, $done) or return;
	Plugins::MallardHelper::FileTags::restart();
	$done->(200, { ok => \1, %{ _fileTagsOut((_settings())[0]) } });
}

1;
