#!/usr/bin/perl
# The plugin's release-date finder (lms-plugin/MallardHelper/ReleaseDates.pm, item 85) against stand-ins for its store and
# MusicBrainz: what it asks, what it keeps (a miss as "", a failure not at all), the records stamped, and that it never
# asks while a server mirrors the store.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (%docs, $mirrored, @asked, %answer);
BEGIN {
	$INC{'Plugins/MallardHelper/Store.pm'} = 1; $INC{'Plugins/MallardHelper/MusicBrainz.pm'} = 1;
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Plugins::MallardHelper::Store;
sub doc { my $d = $docs{ $_[0] }; return $d ? ($d->[0], $d->[1]) : (undef, 0) }
sub view { doc(@_) }
sub put { my ($n, $v, $rev) = @_; my $cur = $docs{$n} ? $docs{$n}[1] : 0; return undef if ($rev // 0) != $cur; $docs{$n} = [ $v, $cur + 1 ]; $cur + 1 }
sub mirrored { $mirrored }
package Plugins::MallardHelper::MusicBrainz;
our $ARTIST_BASE = 'http://mb.test/ws/2/artist';
sub get { my ($url, $cb) = @_; push @asked, $url; my ($id) = $url =~ m{/release/([^?]+)}; my $a = $answer{$id}; ref $a ? $cb->($a) : $cb->(undef, $a // 'HTTP 503') }
package Slim::Music::Import; sub stillScanning { 0 }
# The helper's own search (ById.pm through Ask), as Lyrion would run it: %qobuz term => albums, or undef (no answer).
package Plugins::MallardHelper::Ask; $INC{'Plugins/MallardHelper/Ask.pm'} = 1;
sub ask { my ($client, $words, $cb) = @_; my ($term) = map { /^term:(.*)/s ? $1 : () } @$words; push @main::terms, $term;
	my $a = $main::qobuz{$term}; $cb->(ref $a ? { count => 0 + @$a, albums_loop => $a } : undef) }
package Slim::Player::Client; sub clients { () }
package Slim::Utils::Timers; sub setTimer { my (undef, undef, $cb) = @_; $cb->() }
package main;
our (%qobuz, @terms);
require Plugins::MallardHelper::ReleaseDates;

%answer = (a => { date => '2007-12-03', 'release-group' => { 'first-release-date' => '2007-10-10' } }, b => { date => '1997-05' }, gone => 'HTTP 404');
my @records = ({ mbid => 'a', year => 2007 }, { mbid => 'b', year => 1997 }, { mbid => 'gone' }, { mbid => 'busy' }, { mbid => 'a' }, { year => 1999 });
$mirrored = 1;
Plugins::MallardHelper::ReleaseDates::start(\@records);
ok('nothing asked while a server mirrors the store', !@asked);
$mirrored = 0;
Plugins::MallardHelper::ReleaseDates::start(\@records);
ok('each release asked once (' . join(',', map { m{/release/([^?]+)} } @asked) . ')', join(',', sort map { m{/release/([^?]+)} } @asked) eq 'a,b,busy,gone');
ok('asked as the server asks: the release with its group', $asked[0] =~ m{^http://mb\.test/ws/2/release/[^?]+\?inc=release-groups&fmt=json\z});
my $kept = $docs{'release-dates'}[0]{dates};
ok('kept: the dates found, a release MusicBrainz hasn\'t as none, a failure not at all',
	$kept->{a} eq '2007-10-10' && $kept->{b} eq '1997-05' && exists $kept->{gone} && $kept->{gone} eq '' && !exists $kept->{busy});
ok('the records stamped, a version sharing a release too', $records[0]{released} eq '2007-10-10' && $records[4]{released} eq '2007-10-10' && $records[1]{released} eq '1997-05' && !exists $records[2]{released});
@asked = ();
Plugins::MallardHelper::ReleaseDates::start(\@records);
ok('the next pass asks only what failed', join(',', map { m{/release/([^?]+)} } @asked) eq 'busy');
@asked = (); %docs = ();
my @many = map { +{ mbid => "x$_" } } 1 .. 9;
Plugins::MallardHelper::ReleaseDates::start(\@many);
ok('five failures in a row end the pass (' . (0 + @asked) . ')', @asked == 5);

# Qobuz, the second source (owner, 2 Dec): asked only where MusicBrainz has no date, after its pass; kept by album.
@asked = (); %docs = (); @terms = ();
%answer = (a => { date => '2000-10-02' }, gone => 'HTTP 404');
%qobuz = ('Radiohead Amnesiac' => [ { id => 2, title => 'Amnesiac', artist => 'Radiohead', released => '2001-06-05' },
		{ id => 3, title => 'Amnesiac', artist => 'Radiohead', released => '2009-08-31' } ],
	'Radiohead OK Computer' => [ { id => 9, title => 'OK Computer OKNOTOK', artist => 'Radiohead', released => '2017-06-23' } ],
	'Nobody Nowhere' => []);
my @q = ({ mbid => 'a', title => 'Kid A', subtitle => 'Radiohead' }, { mbid => 'gone', title => 'Amnesiac', subtitle => 'Radiohead' },
	{ title => 'OK Computer', subtitle => 'Radiohead', extid => 'qobuz:album:9' }, { title => 'Nowhere', subtitle => 'Nobody' }, { mbid => 'busy', title => 'Pablo Honey', subtitle => 'Radiohead' });
Plugins::MallardHelper::ReleaseDates::start(\@q);
ok('Qobuz asked only where MusicBrainz has none (' . join(' | ', sort @terms) . ')', join(' | ', sort @terms) eq 'Nobody Nowhere | Radiohead Amnesiac | Radiohead OK Computer');
ok('stamped: MusicBrainz\'s, Qobuz\'s earliest, the Qobuz import by its id, none',
	join(',', map { $_->{released} // '-' } @q) eq '2000-10-02,2001-06-05,2017-06-23,-,-');
my $kq = $docs{'release-dates'}[0]{qobuz};
ok('kept by album beside the MusicBrainz dates, "" for none', ref $kq eq 'HASH' && (grep { $_ eq '' } values %$kq) == 1 && $docs{'release-dates'}[0]{dates}{a} eq '2000-10-02');
@terms = ();
Plugins::MallardHelper::ReleaseDates::start(\@q);
ok('nothing asked of Qobuz twice (' . join(' | ', @terms) . ')', !@terms);
%docs = (); @terms = (); %qobuz = ('Radiohead Amnesiac' => [ { id => 2, title => 'Amnesiac', artist => 'Radiohead' } ]);
$_->{released} = undef for @q; delete $_->{released} for @q;
Plugins::MallardHelper::ReleaseDates::start(\@q);
ok('a helper too old to say the day: nothing kept, the rest wait', !exists(($docs{'release-dates'}[0]{qobuz} || {})->{''}) && !%{ $docs{'release-dates'}[0]{qobuz} || {} } && @terms == 1);

print "\n$pass/" . ($pass + $fail) . " release-date tests passed.\n";
exit($fail ? 1 : 0);
