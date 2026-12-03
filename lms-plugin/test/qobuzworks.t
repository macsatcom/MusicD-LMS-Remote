#!/usr/bin/perl
# A classical Qobuz import's works from Qobuz (item 145; QobuzWorks.pm): Lyrion kept a WORK for disc 3's tracks but not
# disc 1's (titled "I. Allegro"); Qobuz's own album names every track's work, so the page groups both as Qobuz's app does.
use strict;
use warnings;
use utf8;
use FindBin;
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (@asked, $answer, $player);
BEGIN {
	$INC{$_} = 1 for map { "Plugins/MallardHelper/$_.pm" } qw(ApiStreamingLib Ask);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
{ no warnings 'once';
	*Plugins::MallardHelper::ApiStreamingLib::player = sub { $player };
	*Plugins::MallardHelper::Ask::ask = sub { my ($c, $words, $cb) = @_; push @asked, join(' ', @$words); $cb->($answer) };
}
require Plugins::MallardHelper::QobuzWorks;
require Plugins::MallardHelper::Works;

my $K191 = 'Concerto for Bassoon and Orchestra in B-Flat Major, K.191';
my $K495 = 'Concerto for Horn and Orchestra in E-Flat Major, K.495';
sub lyrion {   # Album.pm tracksFor's rows: disc 3's works imported, disc 1's not
	[ { title => 'I. Allegro', trackNum => 1, disc => 1, duration => 426 },
	  { title => 'II. Andante ma adagio', trackNum => 2, disc => 1, duration => 379 },
	  { title => 'III. Rondo. Tempo di menuetto', trackNum => 3, disc => 1, duration => 254 },
	  { title => 'I. Allegro maestoso (Cadenza: Müller)', trackNum => 8, disc => 3, work => $K495, composer => 'Wolfgang Amadeus Mozart' },
	  { title => 'II. Andante cantabile', trackNum => 9, disc => 3, work => $K495, composer => 'Wolfgang Amadeus Mozart' } ]
}
my $loop = [
	{ title => 'I. Allegro', tracknum => 1, disc => 1, work => $K191 },
	{ title => 'II. Andante ma adagio', tracknum => 2, disc => 1, work => $K191 },
	{ title => 'III. Rondo. Tempo di menuetto', tracknum => 3, disc => 1, work => $K191 },
	{ title => 'I. Allegro maestoso (Cadenza: Müller)', tracknum => 8, disc => 3, work => $K495 },
	{ title => 'II. Andante cantabile', tracknum => 9, disc => 3, work => $K495 } ];
my $rec = { offset => 4, extid => 'qobuz:album:0822186054254', title => 'Mozart: The Complete Wind Concertos', genre => 'Classical' };

ok('a classical Qobuz import with tracks lacking a work: its Qobuz id', (Plugins::MallardHelper::QobuzWorks::need($rec, lyrion()) // '') eq '0822186054254');
ok('a letter-and-digit Qobuz id too', (Plugins::MallardHelper::QobuzWorks::need({ %$rec, extid => 'qobuz:album:xb8y7lnq4psqa' }, lyrion()) // '') eq 'xb8y7lnq4psqa');
ok('not a library album from files', !defined Plugins::MallardHelper::QobuzWorks::need({ %$rec, extid => undef }, lyrion()));
ok('not a TIDAL import', !defined Plugins::MallardHelper::QobuzWorks::need({ %$rec, extid => 'tidal:album:1' }, lyrion()));
ok('not a merge of several albums', !defined Plugins::MallardHelper::QobuzWorks::need({ %$rec, partIds => [1, 2] }, lyrion()));
ok('not when every track has its work', !defined Plugins::MallardHelper::QobuzWorks::need($rec, [ grep { $_->{work} } @{ lyrion() } ]));
ok('not a pop album (no genre, no work)', !defined Plugins::MallardHelper::QobuzWorks::need({ %$rec, genre => 'Pop' }, [ map { delete $_->{work}; $_ } @{ lyrion() } ]));
ok('a genre-less album that has some works: yes', defined Plugins::MallardHelper::QobuzWorks::need({ %$rec, genre => undef }, lyrion()));

my $t = lyrion();
ok('fill: the three disc 1 tracks', Plugins::MallardHelper::QobuzWorks::fill($t, $loop) == 3);
ok('each takes its work by disc and number', (grep { ($_->{work} // '') eq $K191 } @$t) == 3 && $t->[3]{work} eq $K495);
my $moved = lyrion();
$moved->[0]{trackNum} = 2; $moved->[1]{trackNum} = 1;   # Lyrion's numbers swapped: the title decides
my $other = [ { %{ $loop->[0] }, work => 'Work A' }, { %{ $loop->[1] }, work => 'Work B' } ];
Plugins::MallardHelper::QobuzWorks::fill($moved, $other);
ok('a place naming another track gives way to the title', $moved->[0]{work} eq 'Work A' && $moved->[1]{work} eq 'Work B');
my $none = lyrion();
ok('a Qobuz track with no work fills nothing', Plugins::MallardHelper::QobuzWorks::fill($none, [ map { { %$_, work => '' } } @$loop ]) == 0 && !$none->[0]{work});

# the page: disc 1 set out as a work, as Qobuz's app does
$player = bless {}, 'Client'; $answer = { count => 5, tracks_loop => $loop };
my $page = lyrion(); my $called = 0;
Plugins::MallardHelper::QobuzWorks::tracks($rec, $page, sub { $called++ });
ok('asks Qobuz for the album by its id, answers once', $called == 1 && "@asked" eq 'mallard album service:qobuz id:0822186054254');
my $o = Plugins::MallardHelper::Works::dress({ album => {} }, $page, 'Gli Angeli Genève', ['Classical']);
ok('disc 1 is a work with its three movements', ref $o->{works} eq 'ARRAY' && $o->{works}[0]{title} eq $K191 && @{ $o->{works}[0]{movements} } == 3);
@asked = (); $page = lyrion();
Plugins::MallardHelper::QobuzWorks::tracks($rec, $page, sub { $called++ });
ok('kept: the next opening asks nothing and still fills', !@asked && $called == 2 && ($page->[0]{work} // '') eq $K191);
my $rec2 = { %$rec, extid => 'qobuz:album:999' }; $answer = undef; $page = lyrion();
Plugins::MallardHelper::QobuzWorks::tracks($rec2, $page, sub { $called++ });
ok('Qobuz not answering: the page as Lyrion has it', $called == 3 && !$page->[0]{work});
$player = undef; my $rec3 = { %$rec, extid => 'qobuz:album:998' }; @asked = ();
Plugins::MallardHelper::QobuzWorks::tracks($rec3, lyrion(), sub { $called++ });
ok('no player: nothing asked, the page answers', $called == 4 && !@asked);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
