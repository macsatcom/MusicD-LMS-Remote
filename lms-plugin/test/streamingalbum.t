#!/usr/bin/perl
# A Qobuz or TIDAL album page's facts and versions (item 137; ApiStreamingAlbum.pm, ApiDiscography.pm viewing): the date,
# the rate, the length and the genre from the service's album, what it doesn't say (TIDAL's genre) from the library's copy
# of the same record (its title without the edition words); the version the page shows is the one Viewing, and first.
use strict;
use warnings;
use utf8;
use FindBin;
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

BEGIN {
	$INC{$_} = 1 for map { "Plugins/MallardHelper/$_.pm" } qw(ApiStreamingLib Ask Index AppSearch Layers Views ApiApps ApiServices);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
require Plugins::MallardHelper::ApiStreamingAlbum;
require Plugins::MallardHelper::ApiDiscography;

# the library: the anniversary edition is the main, a plain copy is its version
my @records = (
	{ offset => 0, title => 'Pocket Full Of Kryptonite (Anniversary Edition)', subtitle => 'Spin Doctors', year => 2011, genre => 'Rock', released => '1991-08-27' },
	{ offset => 1, title => 'Pocket Full Of Kryptonite', subtitle => 'Spin Doctors', year => 1991, genre => 'Pop', versionOf => 0 },
	{ offset => 2, title => 'Mezzanine', subtitle => 'Massive Attack', year => 1998, genre => 'Trip Hop' },
);
my $ix = { records => \@records, byOffset => { map { ($_->{offset} => $_) } @records } };

my $copy = Plugins::MallardHelper::ApiStreamingAlbum::libraryCopy($ix, 'Pocket Full Of Kryptonite (Hi-Res)', 'Spin Doctors (1991)');
ok('the library copy of a service version is found by its bare title and artist, the main first', $copy && $copy->{offset} == 0);
ok('another artist\'s album of that name is not', !Plugins::MallardHelper::ApiStreamingAlbum::libraryCopy($ix, 'Pocket Full Of Kryptonite', 'Someone Else'));

my $qobuz = { count => 2, bits => 24, rate => 96, hires => 1, released => '1991-08-27', genre => 'Alternative & Indie', year => 1991,
	tracks_loop => [ { title => 'Jimmy Olsen\'s Blues', duration => 245, tracknum => 1, disc => 1 }, { title => 'What Time Is It?', duration => '178.6', tracknum => 2, disc => 1 } ] };
my $f = Plugins::MallardHelper::ApiStreamingAlbum::facts({ service => 'qobuz', id => '0886' }, $qobuz, $copy);
ok('Qobuz: its rate as the library writes one (24/96), hi-res', $f->{quality} eq '24/96' && ${ $f->{hires} });
ok('its release day, its genre, its length (the tracks summed)', $f->{released} eq '1991-08-27' && $f->{genre} eq 'Alternative & Indie' && $f->{length} == 424);
ok('each track its length', $f->{tracks}[0]{duration} == 245 && $f->{tracks}[1]{duration} == 178.6 && $f->{tracks}[1]{tracknum} == 2);
ok('the library copy named by its offset', $f->{offset} == 0);

my $cd = Plugins::MallardHelper::ApiStreamingAlbum::facts({ service => 'qobuz', id => '1' }, { count => 0, bits => 16, rate => 44.1, hires => 0, tracks_loop => [] }, undef);
ok('a CD-quality Qobuz album: 16/44.1, not hi-res', $cd->{quality} eq '16/44.1' && !${ $cd->{hires} } && !defined $cd->{length});

my $tidal = { count => 1, bits => '', rate => '', hires => 0, lossless => 1, genre => '', released => '1991-08-27', duration => 2862, tracks_loop => [ { title => 'Two Princes', duration => '' } ] };
my $t = Plugins::MallardHelper::ApiStreamingAlbum::facts({ service => 'tidal', id => '77' }, $tidal, $copy);
ok('TIDAL: lossless is 16/44.1; its genre, which TIDAL never names, the library copy\'s', $t->{quality} eq '16/44.1' && $t->{genre} eq 'Rock');
ok('TIDAL: the album\'s own length when the tracks give none', $t->{length} == 2862 && !defined $t->{tracks}[0]{duration});
my $th = Plugins::MallardHelper::ApiStreamingAlbum::facts({ service => 'tidal', id => '78' }, { %$tidal, hires => 1 }, undef);
ok('TIDAL hi-res says Hi-Res', $th->{quality} eq 'Hi-Res' && ${ $th->{hires} });
my $none = Plugins::MallardHelper::ApiStreamingAlbum::facts({ service => 'qobuz' }, undef, $copy);
ok('a service that can\'t say: the library copy\'s date, genre and year', $none->{released} eq '1991-08-27' && $none->{genre} eq 'Rock' && $none->{year} == 2011 && !defined $none->{quality});

# Versions: the page's own copy is Viewing and first, the library's not
my $list = sub { [
	{ kind => 'library', current => \1, source => 'library', album => { title => 'Pocket Full Of Kryptonite (Anniversary Edition)', year => 2011 } },
	{ kind => 'service', source => 'tidal', row => { title => 'Pocket Full Of Kryptonite', year => 1991, url => 'tidal://album:77' } },
	{ kind => 'service', source => 'qobuz', row => { title => 'Pocket Full Of Kryptonite (Hi-Res)', year => 1991 } },
	{ kind => 'library', source => 'qobuz', album => { title => 'Pocket Full Of Kryptonite', year => 1991, qobuz_id => '0886' } },
] };
my $v = Plugins::MallardHelper::ApiDiscography::viewing($list->(), { service => 'tidal', id => '77', title => 'Pocket Full Of Kryptonite', year => 1991 });
ok('TIDAL by its id: that copy Viewing, first, and the library\'s not', ${ $v->[0]{current} } && $v->[0]{source} eq 'tidal' && !grep { ${ $_->{current} } } @$v[1 .. 3]);
$v = Plugins::MallardHelper::ApiDiscography::viewing($list->(), { service => 'qobuz', id => '', title => 'Pocket Full Of Kryptonite', year => 1991 });
ok('Qobuz (no url) by its title and year', ${ $v->[0]{current} } && $v->[0]{kind} eq 'service' && $v->[0]{source} eq 'qobuz');
$v = Plugins::MallardHelper::ApiDiscography::viewing([ grep { $_->{kind} eq 'library' } @{ $list->() } ], { service => 'qobuz', id => '0886', title => 'Pocket Full Of Kryptonite', year => 1991 });
ok('the library\'s own import of it when the service copy was left out', ${ $v->[0]{current} } && $v->[0]{source} eq 'qobuz' && !${ $v->[1]{current} });
$v = Plugins::MallardHelper::ApiDiscography::viewing($list->(), { service => 'tidal', id => '99', title => 'Something Else (Deluxe)', artist => 'Spin Doctors', year => 2000 });
ok('a page no search found is listed itself, Viewing and first, the rest not', @$v == 5 && ${ $v->[0]{current} } && $v->[0]{source} eq 'tidal' && $v->[0]{label} eq 'Deluxe'
	&& $v->[0]{row}{title} eq 'Something Else (Deluxe)' && !grep { ${ $_->{current} } } @$v[1 .. 4]);

# Now playing's and the share card's date for a streamed album the library hasn't (item 141): Qobuz by its names
{
	no warnings 'once';
	my ($asked, $found) = (0, '0886');
	*Plugins::MallardHelper::ApiStreamingLib::player = sub { 'client' };
	*Plugins::MallardHelper::ApiStreamingLib::findId = sub { my ($a, undef, $then) = @_; $a->{id} = $found; $then->() };
	*Plugins::MallardHelper::Ask::ask = sub { my (undef, $cmd, $cb) = @_; $asked++; $cb->($cmd->[3] eq 'id:0886' ? $qobuz : undef) };
	my $got;
	Plugins::MallardHelper::ApiStreamingAlbum::byNames('Pocket Full Of Kryptonite (Hi-Res)', 'Spin Doctors', sub { $got = shift });
	ok('a streamed album by its names: its release day', $got && $got->{released} eq '1991-08-27' && $got->{year} == 1991);
	Plugins::MallardHelper::ApiStreamingAlbum::byNames('Pocket Full Of Kryptonite (Hi-Res)', 'Spin Doctors', sub { $got = shift });
	ok('asked once, then kept', $asked == 1 && $got->{released} eq '1991-08-27');
	$found = undef;
	Plugins::MallardHelper::ApiStreamingAlbum::byNames('Nothing Like It', 'Nobody', sub { $got = shift });
	ok('Qobuz has none of that name: none', !defined $got);
	Plugins::MallardHelper::ApiStreamingAlbum::byNames('No Artist', '', sub { $got = shift });
	ok('no artist: not asked', !defined $got && $asked == 1);
}

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
