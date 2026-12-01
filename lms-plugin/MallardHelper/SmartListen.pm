package Plugins::MallardHelper::SmartListen;

# WHAT SMART PICKS' SEEDS READ, IN THE PLUGIN (bug-list item 70, Step 5): lib/smartlisten.js — the library as albums
# (credits split as everywhere, the first track's genre, the year) and the play log (one row a track) as album plays (a
# sitting of 4+ different tracks of one library album, each within an hour of the one before) and tracks played alone; a
# row's album is the library's one of that title, or of several the one crediting the row's artist, never a coin toss.
# Then the seeds under a Tune, the genres and decades of the listening for the Tune sheet, and Why these picks' record.
# Pure (records, rows and the time handed in): lib/plugin-parity-smart.test.js holds it to the server's.

use strict;
use utf8;
use POSIX ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::SmartSeeds;
use Plugins::MallardHelper::SmartTune;

use constant SITTING_GAP => 60 * 60 * 1000;
use constant ALBUM_TRACKS => 4;
use constant SEED_CAP => 24;

sub _low { my $s = shift; Plugins::MallardHelper::JS::trim(lc(Plugins::MallardHelper::JS::truthy($s) ? Plugins::MallardHelper::JS::str($s) : '')) }
sub _isNum { Plugins::MallardHelper::JS::isNum(@_) }
sub _artistsOf {
	my $credit = shift;
	[ grep { length $_->{canon} } map { my $k = Plugins::MallardHelper::Search::artistKey($_->{name}); +{ canon => (defined $k ? $k : ''), name => $_->{name} } }
		@{ Plugins::MallardHelper::Search::splitArtistNames(Plugins::MallardHelper::JS::truthy($credit) ? Plugins::MallardHelper::JS::str($credit) : '') } ];
}

# The library as smartseeds' albums, and the log as its album plays and tracks played alone.
sub input {
	my ($records, $rows) = @_;
	my (@albums, %byTitle);
	for my $rec (@{ $records || [] }) {
		next unless ref $rec eq 'HASH' && Plugins::MallardHelper::JS::truthy($rec->{title});
		my $y = $rec->{year};
		my $al = { key => _low($rec->{title}) . '|' . _low($rec->{subtitle}), title => Plugins::MallardHelper::JS::str($rec->{title}), credits => _artistsOf($rec->{subtitle}),
			genres => (Plugins::MallardHelper::JS::truthy($rec->{genre}) ? [ Plugins::MallardHelper::JS::str($rec->{genre}) ] : []), year => (_isNum($y) && $y ? 0 + $y : undef) };
		push @albums, $al;
		push @{ $byTitle{ _low($rec->{title}) } }, $al;
	}
	my $albumOf = sub {
		my $r = shift;
		my @all = @{ $byTitle{ _low($r->{album}) } || [] };
		return $all[0] if @all <= 1;
		my %who = map { ($_->{canon} => 1) } @{ _artistsOf($r->{artist}) };
		my @mine = grep { grep { $who{ $_->{canon} } } @{ $_->{credits} } } @all;
		return @mine == 1 ? $mine[0] : undef;
	};
	my @rows = sort { $a->{ts} <=> $b->{ts} } grep { ref $_ eq 'HASH' && _isNum($_->{ts}) && Plugins::MallardHelper::JS::truthy($_->{album}) } @{ $rows || [] };
	my (%sittings, @order, @trackPlays);
	for my $r (@rows) {
		my $al = $albumOf->($r);
		unless ($al) { push @trackPlays, { key => undef, artists => _artistsOf($r->{artist}), ts => $r->{ts} }; next }
		push @order, $al->{key} unless $sittings{ $al->{key} };
		my $list = $sittings{ $al->{key} } ||= [];
		my $cur = $list->[-1];
		my $track = _low($r->{track}); unless (length $track) { my $c = 0 + $r->{ts}; $track = "$c" }   # a copy: the row's own number stays a number
		if ($cur && $r->{ts} - $cur->{last} <= SITTING_GAP) { $cur->{last} = $r->{ts}; $cur->{tracks}{$track} = 1; push @{ $cur->{rows} }, $r }
		else { push @$list, { start => $r->{ts}, last => $r->{ts}, tracks => { $track => 1 }, rows => [$r] } }
	}
	my @albumPlays;
	for my $key (@order) {
		for my $s (@{ $sittings{$key} }) {
			if (keys(%{ $s->{tracks} }) >= ALBUM_TRACKS) { push @albumPlays, { key => $key, ts => $s->{start} }; next }
			push @trackPlays, { key => $key, artists => _artistsOf($_->{artist}), ts => $_->{ts} } for @{ $s->{rows} };
		}
	}
	return { albums => \@albums, albumPlays => \@albumPlays, trackPlays => \@trackPlays };
}

sub scored {
	my ($records, $rows, $hubs, $now, $half) = @_;
	my $i = input($records, $rows);
	return Plugins::MallardHelper::SmartSeeds::scoreArtists({ %$i, hubs => $hubs, now => $now, halfLifeDays => $half });
}

# The seeds under [tune] (SmartTune; untuned when undef).
sub seeds {
	my ($records, $rows, $hubs, $now, $tune, $cap) = @_;
	my $t = $tune || Plugins::MallardHelper::SmartTune::defaultTune();
	return Plugins::MallardHelper::SmartSeeds::chooseSeeds(scored($records, $rows, $hubs, $now, Plugins::MallardHelper::SmartTune::halfLifeOf($t)), $cap || SEED_CAP, Plugins::MallardHelper::SmartTune::seedTune($t));
}

# The genres (the ten largest) and decades of the listening, untuned, each with its share.
sub listened {
	my ($records, $rows, $hubs, $now) = @_;
	my $sc = scored($records, $rows, $hubs, $now);
	my ($g, $d) = (Plugins::MallardHelper::SmartSeeds::_om(), Plugins::MallardHelper::SmartSeeds::_om());
	for my $r (map { $sc->{v}{$_} } @{ $sc->{k} }) {
		Plugins::MallardHelper::SmartSeeds::_oadd($g, $_, $r->{share}{v}{$_}) for @{ $r->{share}{k} };
		Plugins::MallardHelper::SmartSeeds::_oadd($d, $_, $r->{decades}{v}{$_}) for @{ $r->{decades}{k} };
	}
	my $list = sub {
		my $m = shift;
		my $sum = 0; $sum += $m->{v}{$_} for @{ $m->{k} };
		[ map { +{ name => $_, share => POSIX::floor($m->{v}{$_} / $sum * 1000 + 0.5) / 1000 } } grep { $m->{v}{$_} > 0 } @{ $m->{k} } ];
	};
	my @genres = sort { $b->{share} <=> $a->{share} || ($a->{name} lt $b->{name} ? -1 : 1) } @{ $list->($g) };
	splice @genres, 10 if @genres > 10;
	my @decades = sort { $a->{name} eq 'unknown' ? 1 : $b->{name} eq 'unknown' ? -1 : $a->{name} lt $b->{name} ? -1 : 1 } @{ $list->($d) };
	return { genres => \@genres, decades => \@decades };
}

# Why these picks for a build.
sub whyOfBuild {
	my ($day, $chosen, $noMbid, $tune, $picks, $at) = @_;
	return Plugins::MallardHelper::SmartSeeds::whyOf($day, $chosen, $noMbid, $at, { halfLifeDays => Plugins::MallardHelper::SmartTune::halfLifeOf($tune),
		tuned => Plugins::MallardHelper::SmartTune::describe($tune), picks => [ map { +{ artist => $_->{artist}, seedNames => $_->{seeds} || [] } } @{ $picks || [] } ] });
}

# For the parity test: Maps as [key, value] pairs, a seed's hub as a JSON boolean.
sub _plain {
	my $r = shift;
	return { %$r, hub => ($r->{hub} ? \1 : \0), map { ($_ => Plugins::MallardHelper::SmartSeeds::_pairs($r->{$_})) } grep { ref $r->{$_} eq 'HASH' && $r->{$_}{k} } keys %$r };
}
sub _hash { +{ map { ($_ => 1) } @{ shift() || [] } } }
sub _scored { my ($records, $rows, $hubs, $now, $half) = @_; my $sc = scored($records, $rows, _hash($hubs), $now, $half); [ map { [ $_, _plain($sc->{v}{$_}) ] } @{ $sc->{k} } ] }
sub _seeds {
	my ($records, $rows, $hubs, $now, $tune, $cap) = @_;
	my $t = (ref $tune eq 'HASH' && ref $tune->{more} eq 'ARRAY' && grep { ref $_ eq 'HASH' } @{ $tune->{more} }) ? $tune : Plugins::MallardHelper::SmartTune::parse($tune);   # already a Tune: as it is
	my $c = seeds($records, $rows, _hash($hubs), $now, $t, $cap);
	return { seeds => [ map { _plain($_) } @{ $c->{seeds} } ], left => [ map { _plain($_) } @{ $c->{left} } ], slots => Plugins::MallardHelper::SmartSeeds::_pairs($c->{slots}),
		why => whyOfBuild('2026-12-01', $c, ['Nobody'], $t, [ { artist => 'X', seeds => ['a', 'b', 'c', 'd', 'e'] } ], 5) };
}
sub _listened { my ($records, $rows, $hubs, $now) = @_; listened($records, $rows, _hash($hubs), $now) }
sub _input { input(@_) }

1;
