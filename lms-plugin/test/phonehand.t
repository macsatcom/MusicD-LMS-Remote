#!/usr/bin/perl
# The list goes with the phone, home and away (owner, 3 Dec, item 144; PhoneLists.pm fromQueue/toQueue/streamUrl,
# ApiPhoneHand.pm): leaving home while a room plays, the phone takes the room's queue from the playing track and place;
# coming home while its own list plays, the room takes the list over at that track and place.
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
my (@asked, @ran, @timers, %status, $playing, %prefs);
BEGIN {
	$INC{$_} = 1 for qw(Slim/Utils/Prefs.pm), map { "Plugins/MallardHelper/$_.pm" } qw(Ask Album ApiStreamingLib Index SmartSources Store StreamingLib Phones);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Utils::Prefs; sub preferences { my $ns = shift; bless { ns => $ns }, 'Prefs' } sub dir { $D } sub import { no strict 'refs'; *{ caller() . '::preferences' } = \&preferences }
package Prefs; sub get { my ($s, $k) = @_; exists $prefs{"$s->{ns}:$k"} ? $prefs{"$s->{ns}:$k"} : $s->{ns} eq 'server' ? $D : undef }
package Slim::Control::Request; sub subscribe {}
package Slim::Utils::Timers; sub setTimer { push @timers, [ @_[2, 3] ] }
package Slim::Player::Playlist; our @SHUF; sub shuffle { @SHUF ? 1 : 0 } sub shuffleList { [@SHUF] }
package Slim::Schema; my %F = (11 => 'file:///m/1.flac', 12 => 'file:///m/2.flac', 31 => 'http://radio.example/s');
	sub find { my (undef, undef, $id) = @_; $F{$id} ? bless({ url => $F{$id} }, 'T') : undef }
package T; sub url { $_[0]{url} } sub replay_gain { undef } sub replay_peak { undef } sub album { undef }
package Plugins::MallardHelper::Phones; sub macFor { '02:6d:aa:bb:cc:dd' } sub okDevice { (shift // '') =~ /^[A-Za-z0-9_.-]{4,80}$/ ? 1 : 0 }
package Plugins::MallardHelper::Store; sub mirrored { 0 }
package Plugins::MallardHelper::ApiStreamingLib; sub player { undef }
package Room; sub id { 'aa:bb:cc:dd:ee:01' } sub power { $_[0]{power} } sub execute { push @ran, $_[1] }
package Slim::Player::Client; my $room = bless { power => 0 }, 'Room'; sub getClient { $_[0] eq 'aa:bb:cc:dd:ee:01' ? $room : undef }
package Plugins::MallardHelper::Ask; sub ask { push @asked, $_[1]; my $w = $_[1]; $_[2]->($w->[0] eq 'status' && $w->[1] eq '-' ? { %status } : $w->[0] eq 'status' ? { playlist_loop => $playing } : {}) }
package Plugins::MallardHelper::Index; our $IX; sub ready { $_[0]->($IX) } sub current { $IX }
package Plugins::MallardHelper::Album; use constant TRACK_TAGS => 'acdeu'; sub tracksFor { [] } sub trackRecord { $_[0] }
package main;

require Plugins::MallardHelper::PhoneLists;
require Plugins::MallardHelper::ApiPhoneHand;
my $L = 'Plugins::MallardHelper::PhoneLists';

# ---- pure ----
my $make = sub { my $r = shift; $r->{url} =~ /^radio/ ? undef : { id => $r->{id} } };
my @rows = map { { 'playlist index' => $_->[0], id => $_->[1], url => $_->[2] } } ([5, 'a', 'file:a'], [6, 'r', 'radio:x'], [7, 'b', 'file:b'], [8, 'c', 'file:c']);
my ($items, $start) = $L->can('fromQueue')->(\@rows, 7, $make);
ok('the room\'s queue: every track the phone can play, the playing one\'s place among them', join(',', map { $_->{id} } @$items) eq 'a,b,c' && $start == 1);
ok('a playing track the phone can\'t play (a radio): nothing handed over', !$L->can('fromQueue')->(\@rows, 6, $make));
ok('a playing place not in the rows: nothing', !$L->can('fromQueue')->(\@rows, 9, $make));
my $urlOf = sub { my $id = shift; $id eq 'x' ? undef : "u:$id" };
my ($urls, $s) = $L->can('toQueue')->([qw(a x b c)], 2, $urlOf);
ok('the phone\'s list for the room: each named, one Lyrion can\'t name left out, the playing one\'s place moved up', "@$urls" eq 'u:a u:b u:c' && $s == 1);
ok('the playing one can\'t be named: nothing', !$L->can('toQueue')->([qw(a x b)], 1, $urlOf));
ok('an index past the list: nothing', !$L->can('toQueue')->([qw(a b)], 5, $urlOf));
my $su = $L->can('streamUrl');
ok('a stream as seen in a list', $su->('qobuz-5', 'qobuz://5.mp3') eq 'qobuz://5.mp3');
ok('else as the services name it, in the format each is set to', $su->('qobuz-5', undef, { qobuz => 'mp3' }) eq 'qobuz://5.mp3'
	&& $su->('tidal-9', undef, {}) eq 'tidal://9.flc' && !defined $su->('12', undef, {}) && !defined $su->('qobuz-x', undef, {}));

# ---- the routes ----
my $post = sub { my ($name, $q) = @_; my %r = Plugins::MallardHelper::ApiPhoneHand::posts(); my @got; $r{$name}->($q, sub { @got = @_ }); @got };
my $rec = { offset => 4, image_key => 'okc' };
$Plugins::MallardHelper::Index::IX = { byId => { 70 => $rec } };
%status = (mode => 'pause', playlist_cur_index => 1, time => 61.25, 'playlist repeat' => 2);
my ($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01' });
ok('a room that isn\'t playing: nothing taken', $code == 200 && ${ $a->{none} } && @asked == 1);
$status{mode} = 'play'; @asked = ();
$playing = [ { 'playlist index' => 0, id => 11, url => 'file:///m/1.flac', title => 'Airbag', album_id => 70 },
	{ 'playlist index' => 1, id => 12, url => 'file:///m/2.flac', title => 'Paranoid Android', album_id => 70 },
	{ 'playlist index' => 2, id => -3, url => 'qobuz://777.flac', title => 'Sub' } ];
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01' });
ok('a playing room: its tracks by id, from the playing one and how far in', $code == 200 && join(',', map { $_->{id} } @{ $a->{items} }) eq '11,12,qobuz-777'
	&& $a->{start} == 1 && $a->{ms} == 61250 && $a->{repeat} == 2);
ok('each its library album, no Lyrion address sent, the stream fetchable', $a->{items}[0]{offset} == 4 && !grep({ exists $_->{_url} } @{ $a->{items} })
	&& Plugins::MallardHelper::PhoneFiles::known('qobuz-777'));
ok('the room is left playing until the phone has it', !grep { $_->[0] eq 'pause' } @asked);
($code) = $post->('phone/taken', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01' });
ok('taken: the room paused', $code == 200 && "@{ $asked[-1] }" eq 'pause 1');
($code) = $post->('phone/take', { device_id => 'phone-1', room => 'nope' });
ok('no such room: 404', $code == 404);

@ran = ();
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01', ids => ['11'], index => 0 });
ok('home to a room playing something now: left to it (someone at home is listening)', $code == 409 && ${ $a->{playing} } && !@ran);
$status{mode} = 'pause';
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01', ids => ['11', '31', 'qobuz-777', 'tidal-8', '12'], index => 2, ms => 30_000 });
my ($add) = grep { $_->[1] eq 'addtracks' } @ran;
ok('home: the list on the room, a radio track left out, the stream by the address seen, a TIDAL one as TIDAL names it',
	$code == 200 && $add && "@{ $add->[3] }" eq 'file:///m/1.flac qobuz://777.flac tidal://8.flc file:///m/2.flac' && $a->{start} == 1);
ok('home: the list is put in place, never started (item 166): switched on without resuming, the old list cleared, at the phone\'s track, not playing',
	join('|', map { join(' ', map { ref $_ ? 'LIST' : $_ // '' } @$_) } @ran) eq 'power 1 1|playlist clear|playlist addtracks listRef LIST|playlist jump 1  1'
	&& !grep({ $_->[1] =~ /^(?:loadtracks|playtracks|play)$/ || $_->[0] eq 'play' } @ran) && !@timers);
@ran = (); $room->{power} = 1; @Slim::Player::Playlist::SHUF = (2, 0, 3, 1);
($code) = $post->('phone/give', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01', ids => ['11', '31', 'qobuz-777', 'tidal-8', '12'], index => 2 });
ok('a room that shuffles: the jump finds the phone\'s track in Lyrion\'s shuffled order; already on, not switched on again',
	$code == 200 && $ran[0][1] eq 'clear' && "@{ $ran[-1] }[1,2]" eq 'jump 3' && $ran[-1][4] == 1);
@Slim::Player::Playlist::SHUF = ();
@ran = (); @timers = ();
$prefs{'plugin.qobuz:preferredFormat'} = 5;
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01', ids => ['qobuz-55'], index => 0, ms => 500 });
my ($add2) = grep { $_->[1] eq 'addtracks' } @ran;
ok('a stream never seen: named in the format Qobuz is set to', $code == 200 && $add2->[3][0] eq 'qobuz://55.mp3' && !@timers);
@ran = ();
($code) = $post->('phone/give', { device_id => 'phone-1', room => 'aa:bb:cc:dd:ee:01', ids => ['11', '31'], index => 1 });
ok('the playing track Lyrion can\'t name: 409, the room untouched', $code == 409 && !@ran);
($code) = $post->('phone/give', { device_id => '!', room => 'aa:bb:cc:dd:ee:01', ids => ['11'] });
ok('no phone named: 400', $code == 400);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
