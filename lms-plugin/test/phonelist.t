#!/usr/bin/perl
# Away, the phone is its own player and the plugin its music server (owner, 3 Dec, item 142; PhoneLists.pm,
# ApiPhoneList.pm): a play request becomes a list of tracks by id (Lyrion's queue untouched), each streaming one made
# fetchable; the phone's own list is kept made ahead; its plays reach the log once each.
use strict;
use warnings;
no warnings qw(redefine once);
use utf8;
use FindBin;
use File::Temp qw(tempdir);
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $D = tempdir(CLEANUP => 1);
my (%doc, $mirrored, @kept, @asked, $prefs);
BEGIN {
	$INC{$_} = 1 for qw(Slim/Utils/Prefs.pm), map { "Plugins/MallardHelper/$_.pm" } qw(Ask Album ApiStreamingLib Index SmartSources Store StreamingLib Phones);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Utils::Prefs; sub preferences { bless {}, 'Prefs' } sub dir { $D } sub import { no strict 'refs'; *{ caller() . '::preferences' } = \&preferences }
package Prefs; sub get { $D }
package Slim::Control::Request; sub subscribe {}
package Slim::Schema; my %G = (11 => [-7.5, 0.98, -6.1, 1.0]); sub find { my (undef, undef, $id) = @_; $G{$id} ? bless({ g => $G{$id} }, 'T') : undef }
package T; sub replay_gain { $_[0]{g}[0] } sub replay_peak { $_[0]{g}[1] } sub album { bless { g => [ @{ $_[0]{g} }[2, 3] ] }, 'A' }
package A; sub replay_gain { $_[0]{g}[0] } sub replay_peak { $_[0]{g}[1] }
package Plugins::MallardHelper::Phones; sub macFor { '02:6d:aa:bb:cc:dd' } sub okDevice { (shift // '') =~ /^[A-Za-z0-9_.-]{4,80}$/ ? 1 : 0 }
package Plugins::MallardHelper::Store; sub mirrored { $mirrored } sub doc { ($doc{ $_[0] }, 1) } sub put { $doc{ $_[0] } = $_[1]; 2 }
package Plugins::MallardHelper::ApiStreamingLib; sub player { bless { id => 'aa:aa' }, 'Client' } sub findId { $_[2]->() }
package Client; sub id { $_[0]{id} }
package Plugins::MallardHelper::StreamingLib; sub identify { my $q = shift; ($q->{url} // '') =~ m{^tidal://album:(\d+)} ? { service => 'tidal', id => $1 } : undef }
package Plugins::MallardHelper::Ask; sub ask { push @asked, $_[1]; $_[2]->({ count => 2, title => 'Kid A', artist => 'Radiohead', image => 'https://img.example/kida.jpg',
	tracks_loop => [ { id => 5, title => 'Everything In Its Right Place', duration => 251, tracknum => 1, disc => 1, url => 'tidal://5.flc' },
		{ id => 6, title => 'Kid A', duration => 284, tracknum => 2, disc => 1, url => 'tidal://6.flc' } ] }) }
package Plugins::MallardHelper::Index; our $IX; sub ready { $_[0]->($IX) }
package Plugins::MallardHelper::Album; use constant TRACK_TAGS => 'acdu'; our %T;
	sub tracksFor { $T{ $_[0]{offset} } || [] } sub trackRecord { $_[0] }
package Plugins::MallardHelper::ApiQobuz; sub imageKey { my $u = shift; $u ? "url-$u" : undef }
package Plugins::MallardHelper::ApiRadio; sub _unheardPick { $_[0]{records}[1] }
package main;
require Plugins::MallardHelper::PhoneLists;
require Plugins::MallardHelper::ApiPhoneList;
my $L = 'Plugins::MallardHelper::PhoneLists';
*Plugins::MallardHelper::PhoneFiles::_keep = sub { push @kept, [ $_[0], [ @{ $_[1] } ] ] };

# ---- pure ----
my $it = $L->can('item')->({ id => '11', url => 'file:///music/a.flac', title => 'Airbag', artist => 'Radiohead', album => 'OK Computer', duration => '284.3',
	trackNum => 1, disc => 1, coverId => 'c0ffee' }, { offset => 4, gain => { track => -7.5 } });
ok('a library file: its own id, names, length, place, cover, album offset, gain', $it->{id} eq '11' && $it->{title} eq 'Airbag' && $it->{duration} == 284.3
	&& $it->{tracknum} == 1 && $it->{disc} == 1 && $it->{image_key} eq 'c0ffee' && $it->{offset} == 4 && $it->{gain}{track} == -7.5 && !exists $it->{_url});
my $q = $L->can('item')->({ id => '99', url => 'qobuz://123456.flac', title => 'Teardrop' }, { image_key => 'album-key' });
ok('a Qobuz track in the library: qobuz-<n>, its Lyrion address kept for the caller, the album\'s cover', $q->{id} eq 'qobuz-123456' && $q->{_url} eq 'qobuz://123456.flac' && $q->{image_key} eq 'album-key');
ok('a radio stream is no item', !defined $L->can('item')->({ id => '7', url => 'http://radio.example/live', title => 'Live' }));
my $s = $L->can('serviceItems')->({ title => 'Kid A', artist => 'Radiohead' }, [ { title => 'Idioteque', url => 'tidal://8.flc', duration => 309, tracknum => 8 },
	{ title => 'Broken', url => '' } ], 'url-x');
ok('a service album: each track by its id, the album\'s artist and title, its cover, a stream\'s levelling', @$s == 1 && $s->[0]{id} eq 'tidal-8'
	&& $s->[0]{artist} eq 'Radiohead' && $s->[0]{album} eq 'Kid A' && $s->[0]{image_key} eq 'url-x' && $s->[0]{gain}{remote} && $s->[0]{tracknum} == 8);
my $g = $L->can('gainMode');
ok('no player prefs: levelling off, Lyrion\'s -5 dB for streams', $g->(undef)->{mode} == 0 && $g->(undef)->{remote} == -5 && !exists $g->(undef)->{local});
my $gs = $g->({ replayGainMode => 3, remoteReplayGain => '-3', localReplayGain => -2 });
ok('smart levelling with its own dB for streams and for files with none', $gs->{mode} == 3 && $gs->{remote} == -3 && $gs->{local} == -2);
ok('a mode Lyrion has no such is off', $g->({ replayGainMode => 9 })->{mode} == 0);
my $now = 1_800_000_000_000;
my ($rows, $n) = $L->can('addPlays')->([ { ts => $now - 5000, track => 'Airbag' } ], [ { ts => $now - 5000, track => 'Airbag' }, { ts => $now - 1000, track => 'Kid A', artist => 'Radiohead', album => 'Kid A', duration => 284 },
	{ ts => $now - 1000, track => 'Kid A' }, { ts => $now + 60_000, track => 'Later' }, { ts => $now - 91 * 86_400_000, track => 'Old' }, { ts => $now - 10, track => '' } ], $now);
ok('the log gets each play once: one already there, one sent twice, none from the future or months back, none untitled', $n == 1 && @$rows == 2
	&& $rows->[1]{track} eq 'Kid A' && $rows->[1]{artist} eq 'Radiohead' && $rows->[1]{ts} == $now - 1000);

# ---- the routes ----
my $post = sub { my ($name, $q) = @_; my %r = Plugins::MallardHelper::ApiPhoneList::posts(); my @got; $r{$name}->($q, sub { @got = @_ }); @got };
my @recs = ({ offset => 0, title => 'OK Computer', image_key => 'okc' }, { offset => 1, title => 'Kid A', image_key => 'kida' });
$Plugins::MallardHelper::Index::IX = { records => \@recs, byOffset => { map { ($_->{offset} => $_) } @recs } };
%Plugins::MallardHelper::Album::T = (
	0 => [ { id => '11', url => 'file:///m/1.flac', title => 'Airbag', duration => 284 }, { id => '12', url => 'file:///m/2.flac', title => 'Paranoid Android' },
		{ id => '13', url => 'qobuz://777.flac', title => 'Subterranean' } ],
	1 => [ { id => '21', url => 'file:///m/k1.flac', title => 'Everything' } ],
);
$prefs = undef;
my ($code, $a) = $post->('phone/list', { device_id => 'phone-1', path => '/api/play', body => { offset => 0, zone_or_output_id => 'x', kind => 'play_now' } });
ok('an album: every track by id, in its order, from the top', $code == 200 && join(',', map { $_->{id} } @{ $a->{items} }) eq '11,12,qobuz-777' && $a->{start} == 0);
ok('a file its ReplayGain from Lyrion\'s database, a stream marked one', $a->{items}[0]{gain}{track} == -7.5 && $a->{items}[0]{gain}{album_peak} == 1 && $a->{items}[2]{gain}{remote});
ok('the player\'s levelling said, and no Lyrion address sent', $a->{gain}{mode} == 0 && !grep { exists $_->{_url} } @{ $a->{items} });
ok('the streaming track is fetchable now', Plugins::MallardHelper::PhoneFiles::known('qobuz-777'));
($code, $a) = $post->('phone/list', { device_id => 'phone-1', path => '/mallard/api/play-tracks', body => { offset => 0, tracks => [2, 0, 9] } });
ok('chosen tracks in the order chosen, a gone one skipped', $code == 200 && join(',', map { $_->{id} } @{ $a->{items} }) eq 'qobuz-777,11');
($code) = $post->('phone/list', { device_id => 'phone-1', path => '/api/play-track', body => { offset => 0, track => 7 } });
ok('a track no longer there: 409', $code == 409);
($code, $a) = $post->('phone/list', { device_id => 'phone-1', path => '/api/play-multi', body => { offsets => [1, 0], kind => 'shuffle' } });
ok('several albums one after another, shuffle said', $code == 200 && @{ $a->{items} } == 4 && $a->{items}[0]{id} eq '21' && ${ $a->{shuffle} });
($code, $a) = $post->('phone/list', { device_id => 'phone-1', path => '/api/play-unheard', body => {} });
ok('a random unheard album', $code == 200 && $a->{items}[0]{id} eq '21' && $a->{items}[0]{offset} == 1);
@asked = ();
($code, $a) = $post->('phone/list', { device_id => 'phone-1', path => '/api/streaming/play', body => { url => 'tidal://album:77' } });
ok('a TIDAL album page: its tracks from TIDAL by id, fetchable', $code == 200 && join(',', map { $_->{id} } @{ $a->{items} }) eq 'tidal-5,tidal-6'
	&& "@{ $asked[0] }" eq 'mallard album service:tidal id:77' && $a->{items}[0]{image_key} eq 'url-https://img.example/kida.jpg' && Plugins::MallardHelper::PhoneFiles::known('tidal-6'));
($code, $a) = $post->('phone/list', { device_id => 'phone-1', path => '/api/apps/act', body => { token => 'abc' } });
ok('what can\'t be played away yet says so', $code == 422 && ${ $a->{unsupported} });
($code) = $post->('phone/list', { device_id => '!', path => '/api/play', body => { offset => 0 } });
ok('no phone named: 400', $code == 400);

($code, $a) = $post->('phone/keep', { device_id => 'phone-1', ids => [ '12', 'qobuz-777', 'qobuz-999', '../x', (map { "$_" } 100 .. 160) ], opus => 1 });
ok('kept ahead: library ids and fetchable streams only, at most 50, in Opus (256 kbps when the phone names none)', $code == 200 && @{ $kept[0][1] } == 50 && $kept[0][1][1] eq 'qobuz-777'
	&& !grep({ $_ eq 'qobuz-999' || $_ eq '../x' } @{ $kept[0][1] }) && $kept[0][0]{opus} == 256);
$post->('phone/keep', { device_id => 'phone-1', ids => ['11'] });
ok('a newer ask replaces the older (its own generation)', $kept[1][0]{gen} == $kept[0][0]{gen} + 1 && !$kept[1][0]{opus});
$post->('phone/keep', { device_id => 'phone-1', ids => ['11'], opus => \1, kbps => 96 });
ok('a lighter Opus is kept at its own bitrate (item 177)', $kept[2][0]{opus} == 96);

%doc = (plays => []);
my @counted; { no warnings 'redefine'; *Plugins::MallardHelper::LyrionPlays::count = sub { push @counted, @{ $_[0] } } }
my $play = { ts => int(time() * 1000) - 60_000, track => 'Airbag', artist => 'Radiohead', album => 'OK Computer', duration => 284, id => '11' };
($code, $a) = $post->('phone/plays', { device_id => 'phone-1', plays => [$play] });
ok('a play the phone made goes into the log', $code == 200 && $a->{recorded} == 1 && @{ $doc{plays} } == 1 && $doc{plays}[0]{track} eq 'Airbag');
ok('and is counted in Lyrion by its track id (item 149)', @counted == 1 && $counted[0]{id} eq '11' && $counted[0]{ts} == $play->{ts});
($code, $a) = $post->('phone/plays', { device_id => 'phone-1', plays => [$play] });
ok('sent again (the answer was lost): not counted twice', $code == 200 && $a->{recorded} == 0 && @{ $doc{plays} } == 1 && @counted == 1);
$mirrored = 1;
($code, $a) = $post->('phone/plays', { device_id => 'phone-1', plays => [ { %$play, ts => $play->{ts} + 1000, track => 'Paranoid Android' } ] });
ok('while a server mirrors the store, the plugin writes nothing', $code == 200 && $a->{recorded} == 0 && ${ $a->{server} } && @{ $doc{plays} } == 1);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
