package Plugins::MallardHelper::ReleaseDates;

# EACH ALBUM'S RELEASE DATE, IN THE PLUGIN (bug-list item 85; lib/releasedates.js's copy): asked of MusicBrainz by the
# album's release id (Lyrion's tag M, `mbid`), one album at a time through the one gate (MusicBrainz.pm), in the
# background: the release group's FIRST release date, else the release's own; kept for good in the store doc
# `release-dates` ({ dates: { mbid => date } }, "" = none), a failure not kept (five in a row end the pass). Records carry
# `released` only when known; the Library's "released" sort reads sortKey (Views.pm). It looks only while NO server
# mirrors the store (two finders would ask MusicBrainz twice), and stops while Lyrion scans. lib/plugin-parity-apps.test.js
# holds the pure half to the server's.
# QOBUZ IS THE SECOND SOURCE (owner, 2 Dec): an album MusicBrainz gives no date is looked for through the helper's own
# `mallard search` (ById.pm: `released` = Qobuz's release_date_original), one a second after the MusicBrainz pass — its
# Qobuz import by id, else the same title by the same artist, the earliest day; kept by the album's favourites key in the
# doc's `qobuz` ("" = none). A search that fails, or answers without `released`, is not kept.

use strict;
use Plugins::MallardHelper::Nested;
use Time::HiRes ();
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Search;
# Store and MusicBrainz are named in full and loaded by Plugin.pm: the pure half (releasedOf, stamp, sortKey) loads outside Lyrion.

use constant SAVE_EVERY => 50;
use constant MAX_FAILS => 5;
my $DATE = qr/^[0-9]{4}(?:-[0-9]{2}(?:-[0-9]{2})?)?\z/;
my ($log, $scanning, $gen) = (undef, 0, 0);

# The date a MusicBrainz release answer gives: its release group's first release date, else its own; '' when neither.
sub releasedOf {
	my $j = shift;
	return '' unless ref $j eq 'HASH';
	my $rg = $j->{'release-group'};
	my $first = ref $rg eq 'HASH' && defined $rg->{'first-release-date'} && !ref $rg->{'first-release-date'} ? '' . $rg->{'first-release-date'} : '';
	return $first if $first =~ $DATE;
	my $own = defined $j->{date} && !ref $j->{date} ? '' . $j->{date} : '';
	return $own =~ $DATE ? $own : '';
}

# The release group a MusicBrainz release answer names: its id, '' when none (releasedates.js groupOf, item 121).
sub groupOf {
	my $j = shift;
	my $rg = ref $j eq 'HASH' ? $j->{'release-group'} : undef;
	my $id = ref $rg eq 'HASH' && defined $rg->{id} && !ref $rg->{id} ? '' . $rg->{id} : '';
	return $id =~ /^[0-9a-fA-F-]{36}\z/ ? lc $id : '';
}

sub _text { my $v = shift; defined $v && !ref $v ? '' . $v : '' }
# An album's key for Qobuz's answers (the favourites' key).
sub qobuzKey { my $rec = shift; my $k = Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle}); defined $k ? $k : '' }
# Whether MusicBrainz has had its say on [rec] and gave no date.
sub needsQobuz { my ($rec, $dates) = @_; return 0 unless ref $rec eq 'HASH'; return 1 unless $rec->{mbid}; my $d = $dates->{ '' . $rec->{mbid} }; (defined $d && $d eq '') ? 1 : 0 }

# The day Qobuz gives [rec] among the search answer [albums]: its own Qobuz import by id, else the same title by the same
# artist, the earliest; '' when none (lib/releasedates.js qobuzDateOf).
sub qobuzDateOf {
	my ($rec, $albums) = @_;
	my @dated = grep { ref $_ eq 'HASH' && _text($_->{released}) =~ $DATE } @{ ref $albums eq 'ARRAY' ? $albums : [] };
	if (_text($rec->{extid}) =~ /^qobuz:album:(.+)\z/s) { my $id = $1; my ($own) = grep { _text($_->{id}) eq $id } @dated; return _text($own->{released}) if $own }
	my $t = Plugins::MallardHelper::Search::normalize(_text($rec->{title}));
	my $ar = Plugins::MallardHelper::Search::artistKey(_text($rec->{subtitle}));
	return '' unless length $t && length $ar;
	my @days = sort map { _text($_->{released}) } grep { Plugins::MallardHelper::Search::normalize(_text($_->{title})) eq $t
		&& Plugins::MallardHelper::Search::artistKey(_text($_->{artist})) eq $ar } @dated;
	return @days ? $days[0] : '';
}

# Stamps [records] with what [dates] knows, else [qobuz]: `released` set where known, taken off where not; and `mbGroup`
# from [groups]. { changed, groups }: how many records changed, how many of them in their group.
sub stamp {
	my ($records, $dates, $qobuz, $groups) = @_;
	my ($changed, $moved) = (0, 0);
	for my $rec (@{ $records || [] }) {
		my $d = $rec->{mbid} ? $dates->{ '' . $rec->{mbid} } : '';
		$d = $qobuz->{ qobuzKey($rec) } if (!defined $d || !length $d) && ref $qobuz eq 'HASH';
		my $want = defined $d && length $d ? '' . $d : undef;
		my $had = $rec->{released};
		unless ((!defined $had && !defined $want) || (defined $had && defined $want && $had eq $want)) {
			if (defined $want) { $rec->{released} = $want } else { delete $rec->{released} }
			$changed++;
		}
		my $g = $rec->{mbid} && ref $groups eq 'HASH' ? $groups->{ '' . $rec->{mbid} } : undef;
		$g = defined $g && length $g ? '' . $g : undef;
		my $was = $rec->{mbGroup};
		next if (!defined $was && !defined $g) || (defined $was && defined $g && $was eq $g);
		if (defined $g) { $rec->{mbGroup} = $g } else { delete $rec->{mbGroup} }
		$changed++; $moved++;
	}
	$gen++ if $changed;
	return { changed => 0 + $changed, groups => 0 + $moved };
}

# What the "released" sort orders by: the date when known, else the year (the start of it), else undef (held out).
sub sortKey {
	my $rec = shift;
	return '' . $rec->{released} if defined $rec->{released} && length $rec->{released};
	my $y = defined $rec->{year} && $rec->{year} =~ /^[0-9]+\z/ ? 0 + $rec->{year} : 0;
	return $y > 0 ? sprintf('%04d', $y) : undef;
}

# Changes with every stamp that moved a date (Api.pm's kept answers are keyed on it).
sub signature { 0 + $gen }

sub _dates { my ($d) = Plugins::MallardHelper::Store::view('release-dates'); ref $d eq 'HASH' && ref $d->{dates} eq 'HASH' ? $d->{dates} : {} }
sub _groups { my ($d) = Plugins::MallardHelper::Store::view('release-dates'); ref $d eq 'HASH' && ref $d->{groups} eq 'HASH' ? $d->{groups} : {} }
sub _qobuz { my ($d) = Plugins::MallardHelper::Store::view('release-dates'); ref $d eq 'HASH' && ref $d->{qobuz} eq 'HASH' ? $d->{qobuz} : {} }

# The dates and release groups known, stamped: in a build (Index.pm, [inBuild]: its versions grouped after), or as a pass
# finds them, the library's versions then grouped again where a release group moved (Index.pm regroup).
sub stampFromStore {
	my ($records, $inBuild) = @_;
	my $s = stamp($records, _dates(), _qobuz(), _groups());
	Plugins::MallardHelper::Index::regroup($records) if $s->{groups} && !$inBuild && Plugins::MallardHelper::Index->can('regroup');
	return $s;
}

sub init { $log = shift }
sub _can { !Plugins::MallardHelper::Store::mirrored() }
sub _lyrionScanning { eval { Slim::Music::Import->stillScanning() } ? 1 : 0 }

# [new] (mbid → date) added over what the store holds, never in its place; [part] which map ('dates', or 'qobuz');
# [groupsNew] (mbid → release group) beside the dates.
sub _save {
	my ($new, $part, $groupsNew) = @_;
	$part ||= 'dates';
	return unless %$new;
	for (1 .. 3) {
		my ($d, $rev) = Plugins::MallardHelper::Store::doc('release-dates');
		my %doc = map { ($_ => { %{ ref $d eq 'HASH' && ref $d->{$_} eq 'HASH' ? $d->{$_} : {} } }) } qw(dates qobuz groups);
		$doc{$part} = { %{ $doc{$part} }, %$new };
		$doc{groups} = { %{ $doc{groups} }, %$groupsNew } if $groupsNew && %$groupsNew;
		last if defined Plugins::MallardHelper::Store::put('release-dates', \%doc, $rev);
	}
}

# A pass over the release ids not asked yet ([records]: the index's), the records stamped as answers come.
sub start {
	my $records = shift;
	return if $scanning || !_can() || ref $records ne 'ARRAY';
	my ($known, $grouped) = (_dates(), _groups());
	my %seen;
	my @todo = grep { length $_ && (!exists $known->{$_} || !exists $grouped->{$_}) && !$seen{$_}++ } map { defined $_->{mbid} ? '' . $_->{mbid} : '' } @$records;
	return _askQobuz($records) unless @todo;
	$scanning = 1;
	$log->info('mallard release dates: ' . (0 + @todo) . ' to find on MusicBrainz') if $log;
	(my $base = $Plugins::MallardHelper::MusicBrainz::ARTIST_BASE) =~ s{/artist\z}{/release};
	my (%new, %groups);
	my ($fails, $n) = (0, 0);
	my $t0 = Time::HiRes::time();
	my $end = sub { _save(\%new, 'dates', \%groups); stampFromStore($records); $scanning = 0;
		Plugins::MallardHelper::Perf::job('Release dates from MusicBrainz', Time::HiRes::time() - $t0, "$n asked"); _askQobuz($records) };
	my $next; $next = sub {
		my $mbid = shift @todo;
		if (!defined $mbid || !_can() || _lyrionScanning()) { undef $next; return $end->() }
		Plugins::MallardHelper::MusicBrainz::get("$base/" . Plugins::MallardHelper::JS::encodeURIComponent($mbid) . '?inc=release-groups&fmt=json', sub {
			my ($data, $err) = @_;
			if ($data) { $new{$mbid} = releasedOf($data); $groups{$mbid} = groupOf($data); $fails = 0 }
			elsif (($err // '') =~ /HTTP 40[04]\b/) { $new{$mbid} = ''; $groups{$mbid} = ''; $fails = 0 }   # MusicBrainz has no such release
			elsif (++$fails >= MAX_FAILS) { $log->info('mallard release dates: MusicBrainz is not answering; the rest wait') if $log; @todo = () }
			if (++$n % SAVE_EVERY == 0) { _save(\%new, 'dates', \%groups); %new = (); %groups = (); stampFromStore($records) }
			$next->();
		});
	};
	$next->();
}

# The albums MusicBrainz gave no date, asked of Qobuz through the helper's own search, one a second ([records]: the index's).
sub _askQobuz {
	my $records = shift;
	return if $scanning || !_can();
	my ($known, $asked, %seen) = (_dates(), _qobuz());
	my @todo = grep { my $k = qobuzKey($_); needsQobuz($_, $known) && length $k && !exists $asked->{$k} && !$seen{$k}++ } @$records;
	return unless @todo;
	$scanning = 1;
	$log->info('mallard release dates: ' . (0 + @todo) . ' to find on Qobuz') if $log;
	my ($client) = eval { Slim::Player::Client::clients() };
	my (%new, $n);
	my $t0 = Time::HiRes::time();
	my $end = sub { _save(\%new, 'qobuz'); stampFromStore($records); $scanning = 0;
		Plugins::MallardHelper::Perf::job('Release dates from Qobuz', Time::HiRes::time() - $t0, ($n || 0) . ' asked') };
	my $next; $next = sub {
		return if Plugins::MallardHelper::Nested::later($next);
		my $rec = shift @todo;
		if (!$rec || !_can() || _lyrionScanning()) { undef $next; return $end->() }
		Plugins::MallardHelper::Ask::ask($client, ['mallard', 'search', 'service:qobuz', 'term:' . _text($rec->{subtitle}) . ' ' . _text($rec->{title}), 'count:10'], sub {
			my $r = shift;
			my $albums = $r && defined $r->{count} ? ($r->{albums_loop} || []) : undef;
			# no answer, or one without `released`: not kept, asked on a later pass
			if (!$albums || (@$albums && !grep { ref $_ eq 'HASH' && exists $_->{released} } @$albums)) {
				$log->info('mallard release dates: Qobuz cannot say now; the rest wait') if $log;
				undef $next; return $end->();
			}
			$new{ qobuzKey($rec) } = qobuzDateOf($rec, $albums);
			if (++$n % SAVE_EVERY == 0) { _save(\%new, 'qobuz'); %new = (); stampFromStore($records) }
			Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, sub { $next->() if $next });
		});
	};
	$next->();
}

# For the parity test: [records] stamped from [dates], then each one's sort key.
sub _stamp { my ($records, $dates, $qobuz, $groups) = @_; my $s = stamp($records, $dates, $qobuz, $groups);
	{ count => $s, records => [ map { +{ (defined $_->{released} ? (released => $_->{released}) : ()), (defined $_->{mbGroup} ? (mbGroup => $_->{mbGroup}) : ()), key => sortKey($_) } } @$records ] } }

1;
