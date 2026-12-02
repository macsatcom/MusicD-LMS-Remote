package Plugins::MallardHelper::ApiSettings;

# THE APP'S SETTINGS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET /mallard/api/settings/home-rows    POST { rows } (answered with what was STORED, repaired)
#   GET /mallard/api/settings/features     every opt-in feature, and whether any album is merged (the side menu)
#   GET /mallard/api/settings/shelf        POST { enabled: true|false }
#   GET /mallard/api/settings/share-card   POST { review: true|false } (whether the card carries the review)
# Kept in the store's "settings"; every change refused while a server mirrors the store.

use strict;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Store;

sub routes { ('settings/home-rows' => \&_rows, 'settings/features' => \&_features, 'settings/shelf' => \&_shelf, 'settings/share-card' => \&_card) }
sub posts { ('settings/home-rows' => \&_setRows, 'settings/shelf' => \&_setShelf, 'settings/share-card' => \&_setCard) }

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
sub _card { $_[1]->(200, { review => _review() }) }

sub _setCard {
	my ($q, $done) = @_;
	return $done->(400, { error => 'review must be true or false' }) unless Plugins::MallardHelper::Settings::isBool($q->{review});
	_save({ shareCardReview => ($q->{review} ? \1 : \0) }, $done) or return;
	$done->(200, { ok => \1, review => _review() });
}

1;
