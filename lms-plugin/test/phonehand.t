#!/usr/bin/perl
# The list goes with the phone, home and away (owner, 3 Dec, item 144; PhoneLists.pm fromQueue/toQueue/streamUrl,
# ApiPhoneHand.pm): leaving home, the phone takes the room's queue from the current track and place; coming home, the room
# takes the phone's list over at that track. As the owner sets it (item 219, Transfer.pm): the last zone that played, playing
# or not; that zone stopped and cleared only when asked; home to the default home zone; each way switched off on its own.
use strict;
use warnings;
no warnings qw(redefine once);
use utf8;
use FindBin;
use File::Temp qw(tempdir);
use JSON::PP;
my ($Y, $N) = (JSON::PP::true, JSON::PP::false);
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $D = tempdir(CLEANUP => 1);
my (@asked, @ran, @timers, %status, $playing, %prefs, $settings, @saved);
BEGIN {
	$INC{$_} = 1 for qw(Slim/Utils/Prefs.pm), map { "Plugins/MallardHelper/$_.pm" } qw(Ask Album ApiStreamingLib Index SmartSources Store StreamingLib Phones);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Utils::Prefs; sub preferences { my $ns = shift; bless { ns => $ns }, 'Prefs' } sub dir { $D } sub import { no strict 'refs'; *{ caller() . '::preferences' } = \&preferences }
package Prefs; sub set { $prefs{"$_[0]{ns}:$_[1]"} = $_[2] } sub get { my ($s, $k) = @_; exists $prefs{"$s->{ns}:$k"} ? $prefs{"$s->{ns}:$k"} : $s->{ns} eq 'server' ? $D : undef }
package Slim::Control::Request; sub subscribe {}
package Slim::Utils::Timers; sub setTimer { push @timers, [ @_[2, 3] ] }
package Slim::Player::Playlist; our @SHUF; sub shuffle { @SHUF ? 1 : 0 } sub shuffleList { [@SHUF] }
package Slim::Schema; my %F = (11 => 'file:///m/1.flac', 12 => 'file:///m/2.flac', 31 => 'http://radio.example/s');
	sub find { my (undef, undef, $id) = @_; $F{$id} ? bless({ url => $F{$id} }, 'T') : undef }
package T; sub url { $_[0]{url} } sub replay_gain { undef } sub replay_peak { undef } sub album { undef }
package Plugins::MallardHelper::Phones; our %AWAY; sub away { $AWAY{ $_[0] } ? 1 : 0 } sub macFor { '02:6d:aa:bb:cc:dd' } sub okDevice { (shift // '') =~ /^[A-Za-z0-9_.-]{4,80}$/ ? 1 : 0 }
package Plugins::MallardHelper::Store; sub mirrored { 0 } sub doc { ($settings, 1) }
package Plugins::MallardHelper::ApiSettings; sub _save { push @saved, $_[0]; $settings = JSON::PP->new->decode(JSON::PP->new->encode({ %{ $settings || {} }, %{ $_[0] } })); 1 }
package Plugins::MallardHelper::ApiStreamingLib; sub player { undef }
package Room; sub id { $_[0]{id} } sub name { $_[0]{id} eq 'aa:bb:cc:dd:ee:01' ? 'Kitchen' : undef } sub power { $_[0]{power} } sub execute { push @ran, [ $_[0]{id}, @{ $_[1] } ] } sub master { $_[0]{master} || $_[0] }
package Slim::Player::Client; my $room = bless { id => 'aa:bb:cc:dd:ee:01', power => 0 }, 'Room'; my $den = bless { id => 'aa:bb:cc:dd:ee:02', power => 1 }, 'Room';
	my %phone = map { ($_ => bless { id => $_, power => 1 }, 'Room') } qw(02:6d:aa:bb:cc:dd 02:6d:11:22:33:44);
	sub getClient { $_[0] eq 'aa:bb:cc:dd:ee:01' ? $room : $_[0] eq 'aa:bb:cc:dd:ee:02' ? $den : $phone{ $_[0] } }
package Slim::Player::Source; our %MODE; sub playmode { $MODE{ $_[0]{id} } // 'stop' }
package Req; sub client { $_[0]{client} }
package Plugins::MallardHelper::Ask; sub ask { push @asked, [ @{ $_[1] } ]; my $w = $_[1]; $_[2]->($w->[0] eq 'status' && $w->[1] eq '-' ? { %status } : $w->[0] eq 'status' ? { playlist_loop => $playing } : {}) }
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
my $get = sub { my %r = Plugins::MallardHelper::ApiPhoneHand::routes(); my @got; $r{ $_[0] }->({}, sub { @got = @_ }); @got };
my $T = 'Plugins::MallardHelper::Transfer';
my $R1 = 'aa:bb:cc:dd:ee:01'; my $R2 = 'aa:bb:cc:dd:ee:02';
my $rec = { offset => 4, image_key => 'okc' };
$Plugins::MallardHelper::Index::IX = { byId => { 70 => $rec } };
$playing = [ { 'playlist index' => 0, id => 11, url => 'file:///m/1.flac', title => 'Airbag', album_id => 70 },
	{ 'playlist index' => 1, id => 12, url => 'file:///m/2.flac', title => 'Paranoid Android', album_id => 70 },
	{ 'playlist index' => 2, id => -3, url => 'qobuz://777.flac', title => 'Sub' } ];

# the switches: their defaults, and stored as the apps set them
my ($code, $a) = $get->('settings/transfer');
ok('the switches by default: Transfer Queue on, Stop Transfer Zone Playing off, Away from Home Transfer Queue on, the last zone that played',
	$code == 200 && ${ $a->{out} } && !${ $a->{stopHome} } && ${ $a->{in} } && $a->{homeRoom} eq '');
($code) = $post->('settings/transfer', { out => 'yes' });
ok('a switch that isn\'t true or false: 400, nothing kept', $code == 400 && !@saved);
($code, $a) = $post->('settings/transfer', { stopHome => $Y, homeRoom => $R2 });
ok('a change kept in the settings, the rest as they were', $code == 200 && ${ $a->{stopHome} } && ${ $a->{out} } && $a->{homeRoom} eq $R2
	&& ${ $settings->{transfer}{stopHome} } && ${ $settings->{transfer}{in} });
$settings = undef; @saved = ();

# the last zone that played: Lyrion's news of a player playing now, its group's master; a Mallard device only at home (item 220)
my $heard = Plugins::MallardHelper::Transfer->can('_heard');
$heard->(bless { client => bless({ id => $R2 }, 'Room') }, 'Req');
ok('a player not playing isn\'t the last zone that played', $T->can('lastZone')->() eq '');
$Slim::Player::Source::MODE{'02:6d:11:22:33:44'} = 'play'; $Plugins::MallardHelper::Phones::AWAY{'02:6d:11:22:33:44'} = 1;
$heard->(bless { client => bless({ id => '02:6d:11:22:33:44' }, 'Room') }, 'Req');
ok('a Mallard device playing AWAY isn\'t (its music is its own then)', $T->can('lastZone')->() eq '');
$Plugins::MallardHelper::Phones::AWAY{'02:6d:11:22:33:44'} = 0;
$heard->(bless { client => bless({ id => '02:6d:11:22:33:44' }, 'Room') }, 'Req');
ok('a Mallard device playing AT HOME is, as any zone (the owner\'s FiiO R7)', $T->can('lastZone')->() eq '02:6d:11:22:33:44');
$prefs{'plugin.mallardhelper:lastZone'} = undef;
$Slim::Player::Source::MODE{$R2} = 'play';
$heard->(bless { client => bless({ id => 'aa:bb:cc:dd:ee:09', master => bless({ id => $R2 }, 'Room') }, 'Room') }, 'Req');
ok('a synced player playing: its group\'s master is', $T->can('lastZone')->() eq $R2);
$prefs{'plugin.mallardhelper:lastZone'} = undef;

# going away
%status = (mode => 'stop', playlist_cur_index => 1, playlist_tracks => 0, time => 0, 'playlist repeat' => 0);
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => $R1 });
ok('a zone whose queue is empty: nothing taken', $code == 200 && ${ $a->{none} } && @asked == 1);
%status = (mode => 'pause', playlist_cur_index => 1, playlist_tracks => 3, time => 61.25, 'playlist repeat' => 2); @asked = ();
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => $R1 });
ok('a zone NOT PLAYING still hands its queue over (item 219): its tracks by id, from the current one and how far in',
	$code == 200 && join(',', map { $_->{id} } @{ $a->{items} }) eq '11,12,qobuz-777' && $a->{start} == 1 && $a->{ms} == 61250 && $a->{repeat} == 2
	&& $a->{room} eq $R1);
ok('each its library album, no Lyrion address sent, the stream fetchable', $a->{items}[0]{offset} == 4 && !grep({ exists $_->{_url} } @{ $a->{items} })
	&& Plugins::MallardHelper::PhoneFiles::known('qobuz-777'));
ok('taking changes nothing in the zone', !grep { $_->[0] =~ /^(?:pause|stop|playlist)$/ } @asked);
$prefs{'plugin.mallardhelper:lastZone'} = $R2; @asked = ();
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => $R1 });
ok('the LAST ZONE THAT PLAYED is the one taken from, whichever the phone kept', $code == 200 && $a->{room} eq $R2 && $asked[0][0] eq 'status');
$prefs{'plugin.mallardhelper:lastZone'} = '02:6d:aa:bb:cc:dd'; @asked = ();
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => $R1 });
ok('the phone\'s OWN player as the last zone: never taken from, the room it asked for instead', $code == 200 && $a->{room} eq $R1);
$prefs{'plugin.mallardhelper:lastZone'} = 'gone:00'; @asked = ();
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => $R1 });
ok('a last zone Lyrion no longer has: the phone\'s room', $code == 200 && $a->{room} eq $R1);
$prefs{'plugin.mallardhelper:lastZone'} = undef;
@asked = ();
($code, $a) = $post->('phone/taken', { device_id => 'phone-1', room => $R1 });
ok('taken, Stop Transfer Zone Playing off: the zone plays on and keeps its queue', $code == 200 && !${ $a->{stopped} } && !@asked);
$settings = { transfer => { stopHome => $Y } };
($code, $a) = $post->('phone/taken', { device_id => 'phone-1', room => $R1 });
ok('taken, Stop Transfer Zone Playing on: the zone stopped, then its queue cleared',
	$code == 200 && ${ $a->{stopped} } && join('|', map { "@$_" } @asked) eq 'stop|playlist clear');
$settings = { transfer => { out => $N } }; @asked = ();
($code, $a) = $post->('phone/take', { device_id => 'phone-1', room => $R1 });
ok('Transfer Queue off: nothing taken, Lyrion not even asked', $code == 200 && ${ $a->{none} } && ${ $a->{off} } && !@asked);
$settings = undef;
($code) = $post->('phone/take', { device_id => 'phone-1', room => 'nope' });
ok('no such room: 404', $code == 404);

# coming home
@ran = (); $status{mode} = 'play';
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11'], index => 0 });
ok('home to a room playing something now: left to it (someone at home is listening)', $code == 409 && ${ $a->{playing} } && !@ran
	&& $a->{error} eq 'Kitchen is playing' && $a->{room} eq $R1);   # words the phone shows (item 221)
$status{mode} = 'pause';
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11', '31', 'qobuz-777', 'tidal-8', '12'], index => 2, ms => 30_000 });
my ($add) = grep { $_->[2] eq 'addtracks' } @ran;
ok('home: the list on the room, a radio track left out, the stream by the address seen, a TIDAL one as TIDAL names it',
	$code == 200 && $add && "@{ $add->[4] }" eq 'file:///m/1.flac qobuz://777.flac tidal://8.flc file:///m/2.flac' && $a->{start} == 1 && $a->{room} eq $R1);
ok('home: the list is put in place, never started (item 166): switched on without resuming, the old list cleared, at the phone\'s track, not playing',
	join('|', map { join(' ', map { ref $_ ? 'LIST' : $_ // '' } @$_[1 .. $#$_]) } @ran) eq 'power 1 1|playlist clear|playlist addtracks listRef LIST|playlist jump 1  1'
	&& !grep({ $_->[2] =~ /^(?:loadtracks|playtracks|play)$/ || $_->[1] eq 'play' } @ran) && !@timers);
@ran = (); $room->{power} = 1; @Slim::Player::Playlist::SHUF = (2, 0, 3, 1);
($code) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11', '31', 'qobuz-777', 'tidal-8', '12'], index => 2 });
ok('a room that shuffles: the jump finds the phone\'s track in Lyrion\'s shuffled order; already on, not switched on again',
	$code == 200 && $ran[0][2] eq 'clear' && "@{ $ran[-1] }[2,3]" eq 'jump 3' && $ran[-1][5] == 1);
@Slim::Player::Playlist::SHUF = ();
@ran = (); @timers = ();
$prefs{'plugin.qobuz:preferredFormat'} = 5;
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['qobuz-55'], index => 0, ms => 500 });
my ($add2) = grep { $_->[2] eq 'addtracks' } @ran;
ok('a stream never seen: named in the format Qobuz is set to', $code == 200 && $add2->[4][0] eq 'qobuz://55.mp3' && !@timers);
@ran = ();
$prefs{'plugin.mallardhelper:lastZone'} = $R2;
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11'], index => 0 });
ok('no default home zone: the last zone that played is given the list', $code == 200 && $a->{room} eq $R2 && !grep { $_->[0] ne $R2 } @ran);
@ran = (); $settings = { transfer => { homeRoom => $R1 } };
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R2, ids => ['11'], index => 0 });
ok('the DEFAULT HOME ZONE is given the list, whichever the phone kept or played last', $code == 200 && $a->{room} eq $R1 && !grep { $_->[0] ne $R1 } @ran);
@ran = (); $settings = { transfer => { homeRoom => '02:6d:aa:bb:cc:dd' } };
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11'], index => 0 });
ok('the phone\'s OWN player as the default home zone: never given to, the last zone that played instead', $code == 200 && $a->{room} eq $R2);
@ran = (); $settings = { transfer => { homeRoom => '02:6d:11:22:33:44' } };
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11'], index => 0 });
ok('ANOTHER Mallard device as the default home zone is given the list', $code == 200 && $a->{room} eq '02:6d:11:22:33:44');
@ran = (); $settings = { transfer => { in => $N } };
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11'], index => 0 });
ok('Away from Home Transfer Queue off: no zone touched', $code == 200 && ${ $a->{off} } && !@ran);
($code, $a) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11'], index => 0, here => $Y });
ok('HERE (item 221): the phone\'s own player is given the trip\'s list, whatever the switches say, not playing',
	$code == 200 && $a->{room} eq '02:6d:aa:bb:cc:dd' && (grep { $_->[0] eq '02:6d:aa:bb:cc:dd' && $_->[2] eq 'addtracks' } @ran)
	&& !grep { $_->[0] ne '02:6d:aa:bb:cc:dd' || $_->[1] eq 'play' } @ran);
$settings = undef; $prefs{'plugin.mallardhelper:lastZone'} = undef;
@ran = ();
($code) = $post->('phone/give', { device_id => 'phone-1', room => $R1, ids => ['11', '31'], index => 1 });
ok('the playing track Lyrion can\'t name: 409, the room untouched', $code == 409 && !@ran);
($code) = $post->('phone/give', { device_id => '!', room => $R1, ids => ['11'] });
ok('no phone named: 400', $code == 400);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
