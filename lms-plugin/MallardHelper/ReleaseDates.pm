package Plugins::MallardHelper::ReleaseDates;

# EACH ALBUM'S RELEASE DATE, IN THE PLUGIN (bug-list item 85; lib/releasedates.js's copy): asked of MusicBrainz by the
# album's release id (Lyrion's tag M, `mbid`), one album at a time through the one gate (MusicBrainz.pm), in the
# background: the release group's FIRST release date, else the release's own; kept for good in the store doc
# `release-dates` ({ dates: { mbid => date } }, "" = none), a failure not kept (five in a row end the pass). Records carry
# `released` only when known; the Library's "released" sort reads sortKey (Views.pm). It looks only while NO server
# mirrors the store (two finders would ask MusicBrainz twice), and stops while Lyrion scans. lib/plugin-parity-apps.test.js
# holds the pure half to the server's.

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::JS;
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

# Stamps [records] with what [dates] knows: `released` set where known, taken off where not; how many changed.
sub stamp {
	my ($records, $dates) = @_;
	my $changed = 0;
	for my $rec (@{ $records || [] }) {
		my $d = $rec->{mbid} ? $dates->{ '' . $rec->{mbid} } : '';
		my $want = defined $d && length $d ? '' . $d : undef;
		my $had = $rec->{released};
		next if (!defined $had && !defined $want) || (defined $had && defined $want && $had eq $want);
		if (defined $want) { $rec->{released} = $want } else { delete $rec->{released} }
		$changed++;
	}
	$gen++ if $changed;
	return 0 + $changed;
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

# After a build (Index.pm): the dates known, stamped.
sub stampFromStore { stamp(shift, _dates()) }

sub init { $log = shift }
sub _can { !Plugins::MallardHelper::Store::mirrored() }
sub _lyrionScanning { eval { Slim::Music::Import->stillScanning() } ? 1 : 0 }

# [new] (mbid → date) added over what the store holds, never in its place.
sub _save {
	my $new = shift;
	return unless %$new;
	for (1 .. 3) {
		my ($d, $rev) = Plugins::MallardHelper::Store::doc('release-dates');
		my %all = (%{ ref $d eq 'HASH' && ref $d->{dates} eq 'HASH' ? $d->{dates} : {} }, %$new);
		last if defined Plugins::MallardHelper::Store::put('release-dates', { dates => \%all }, $rev);
	}
}

# A pass over the release ids not asked yet ([records]: the index's), the records stamped as answers come.
sub start {
	my $records = shift;
	return if $scanning || !_can() || ref $records ne 'ARRAY';
	my $known = _dates();
	my %seen;
	my @todo = grep { length $_ && !exists $known->{$_} && !$seen{$_}++ } map { defined $_->{mbid} ? '' . $_->{mbid} : '' } @$records;
	return unless @todo;
	$scanning = 1;
	$log->info('mallard release dates: ' . (0 + @todo) . ' to find on MusicBrainz') if $log;
	(my $base = $Plugins::MallardHelper::MusicBrainz::ARTIST_BASE) =~ s{/artist\z}{/release};
	my %new;
	my ($fails, $n) = (0, 0);
	my $end = sub { _save(\%new); stampFromStore($records); $scanning = 0 };
	my $next; $next = sub {
		my $mbid = shift @todo;
		if (!defined $mbid || !_can() || _lyrionScanning()) { undef $next; return $end->() }
		Plugins::MallardHelper::MusicBrainz::get("$base/" . Plugins::MallardHelper::JS::encodeURIComponent($mbid) . '?inc=release-groups&fmt=json', sub {
			my ($data, $err) = @_;
			if ($data) { $new{$mbid} = releasedOf($data); $fails = 0 }
			elsif (($err // '') =~ /HTTP 40[04]\b/) { $new{$mbid} = ''; $fails = 0 }   # MusicBrainz has no such release
			elsif (++$fails >= MAX_FAILS) { $log->info('mallard release dates: MusicBrainz is not answering; the rest wait') if $log; @todo = () }
			if (++$n % SAVE_EVERY == 0) { _save(\%new); %new = (); stampFromStore($records) }
			$next->();
		});
	};
	$next->();
}

# For the parity test: [records] stamped from [dates], then each one's sort key.
sub _stamp { my ($records, $dates) = @_; stamp($records, $dates); [ map { +{ (defined $_->{released} ? (released => $_->{released}) : ()), key => sortKey($_) } } @$records ] }

1;
