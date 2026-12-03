#!/usr/bin/perl
# A streamed Qobuz album found again by artist and title (item 146; SmartSources.pm find): Now playing's album name, a Smart
# Pick's page. Orpheus Chamber Orchestra has more than 20 albums on Qobuz, so the artist's first 20 can lack the one playing
# ("Couldn't find that album on Qobuz any more"); the artist and album searched together find it.
use strict;
use warnings;
use utf8;
use FindBin;
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (@terms, %answers);
BEGIN {
	$INC{$_} = 1 for map { "Plugins/MallardHelper/$_.pm" } qw(ApiQobuz Ask);
	$INC{'Slim/Player/Client.pm'} = 1;
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
{ no warnings 'once';
	*Slim::Player::Client::getClient = sub { bless {}, 'Client' };
	*Plugins::MallardHelper::ApiQobuz::searchAlbums = sub { my ($c, $term, $n, $cb) = @_; push @terms, $term; $cb->($answers{$term} || []) };
}
require Plugins::MallardHelper::SmartSources;

my $artist = 'Orpheus Chamber Orchestra', my $album = 'Haydn: Symphonies Nos.Hob.I:81 & Hob.I:45 "Farewell"';
my $row = { title => $album, artist => 'Orpheus Chamber Orchestra (1988)', play => { cmd => ['qobuz', 'playlist', 'play'] } };
my @twenty = map { { title => "Album $_", artist => 'Orpheus Chamber Orchestra (1990)', play => {} } } 1 .. 20;

%answers = ($artist => \@twenty, "$artist $album" => [ @twenty[0 .. 2], $row ]);
my $hit; Plugins::MallardHelper::SmartSources::find('p1', $artist, $album, 'qobuz', sub { $hit = shift });
ok('not in the artist\'s first 20: found by the artist and album together', $hit && $hit->{row} == $row && $hit->{service} eq 'qobuz');
ok('the artist alone asked first, then both', "@terms" eq "$artist $artist $album");

@terms = (); %answers = ($artist => [ @twenty, $row ]); $hit = undef;
Plugins::MallardHelper::SmartSources::find('p1', $artist, $album, 'qobuz', sub { $hit = shift });
ok('in the artist\'s list: found with one search', $hit && $hit->{row} == $row && @terms == 1);

@terms = (); %answers = (); my ($called, $none) = (0, 'x');
Plugins::MallardHelper::SmartSources::find('p1', $artist, $album, 'qobuz', sub { $called++; $none = shift });
ok('found by neither: undef, answered once', $called == 1 && !defined $none && @terms == 2);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
