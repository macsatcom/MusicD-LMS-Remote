package Plugins::MallardHelper::SmartFetch;

# WHAT SMART PICKS READS FROM THE WEB, IN THE PLUGIN (bug-list item 70, Step 5): lib/discovery.js's answers read —
# ListenBrainz's similar artists (rows { mbid, name, comment, type, score, seed }) and its sitewide chart (rows { mbid,
# name, listens }) — and artistHit (lib/discovery.js, used by lib/albuminfo.js artistMbid), the MusicBrainz artist row that IS a name. Pure:
# lib/plugin-parity-smart.test.js holds them to the server's. The fetching (and the hub set, the per-seed cache) is the
# build's, Step 5. Change one, change both.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { Plugins::MallardHelper::JS::str(@_) }
sub _n { my $n = Plugins::MallardHelper::JS::num(shift); defined $n && $n == $n && $n != 9**9**9 && $n != -9**9**9 ? ($n || 0) : 0 }   # Number(x) || 0

sub similarRowsOf {
	my $rows = shift;
	return [] unless ref $rows eq 'ARRAY';
	[ map { +{ mbid => _s($_->{artist_mbid}), name => _s($_->{name}), comment => (_t($_->{comment}) ? _s($_->{comment}) : ''), type => (_t($_->{type}) ? _s($_->{type}) : ''),
		score => _n($_->{score}), seed => (_t($_->{reference_mbid}) ? _s($_->{reference_mbid}) : '') } } grep { ref $_ eq 'HASH' && _t($_->{artist_mbid}) && _t($_->{name}) } @$rows ];
}

sub topRowsOf {
	my $json = shift;
	my $rows = ref $json eq 'HASH' && ref $json->{payload} eq 'HASH' ? $json->{payload}{artists} : undef;
	return [] unless ref $rows eq 'ARRAY';
	[ map { +{ mbid => (_t($_->{artist_mbid}) ? _s($_->{artist_mbid}) : ''), name => _s($_->{artist_name}), listens => _n($_->{listen_count}) } } grep { ref $_ eq 'HASH' && _t($_->{artist_name}) } @$rows ];
}

# The MusicBrainz artist row that IS [nm]: its artistKey, else its name as written, else (a name that folds to nothing) the first.
sub artistHit {
	my ($rows, $nm) = @_;
	my $key = sub { my $k = Plugins::MallardHelper::Search::artistKey(shift); defined $k ? $k : '' };
	my $raw = sub { my $x = shift; lc Plugins::MallardHelper::JS::trim(_t($x) ? _s($x) : '') };
	my $want = $key->($nm);
	my @r = grep { _t($_) } @{ $rows || [] };
	if (length $want) { my ($h) = grep { ref $_ eq 'HASH' && $key->(_t($_->{name}) ? $_->{name} : '') eq $want } @r; return $h if $h }
	my ($h) = grep { ref $_ eq 'HASH' && $raw->($_->{name}) eq $raw->($nm) } @r;
	return $h if $h;
	return length $want ? undef : $rows->[0];
}

1;
