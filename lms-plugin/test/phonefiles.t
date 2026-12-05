#!/usr/bin/perl
# This phone's tracks made by the plugin (lms-plugin/MallardHelper/PhoneFiles.pm; owner, 2 Dec: away, a Qobuz album's
# third track came to the phone as nothing, the phone's cache kept that nothing as the track, and playback stopped).
# Against stand-ins for Lyrion: a download is kept only when it is whole; a streaming track's Opus is made AS IT
# DOWNLOADS; a making that fails lets the download go and is tried once more from the service; and the answer to the
# phone never says "200" with no audio, and is CUT SHORT — never ended as if whole — when its making fails part-way.
use strict;
use warnings;
no warnings qw(redefine once);
use FindBin;
use File::Temp qw(tempdir);
use File::Spec::Functions qw(catfile);

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $D = tempdir(CLEANUP => 1);
my (@timers, @downloads, @makes, @sent, @closed, @replied);
BEGIN {
	$INC{$_} = 1 for qw(Slim/Utils/Prefs.pm Plugins/MallardHelper/Ask.pm);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Utils::Prefs; sub preferences { bless {}, 'Prefs' } sub dir { $D } sub import { no strict 'refs'; *{ caller() . '::preferences' } = \&preferences }
package Prefs; sub get { $D }
package Slim::Control::Request; sub subscribe {}
package Slim::Utils::Timers; sub setTimer { push @timers, $_[2] } sub killTimers {}
package Slim::Player::Client; sub getClient { bless { id => $_[0] }, 'Client' }
package Client; sub id { $_[0]{id} }
package Slim::Networking::SimpleAsyncHTTP; sub new { my ($c, $ok, $err, $o) = @_; bless { ok => $ok, err => $err, o => $o }, $c } sub get { push @downloads, $_[0] }
package Plugins::MallardHelper::Ask; sub ask { $_[2]->({ stream_url => 'https://streaming.example/t.flac', mime => 'audio/flac' }) }
package Headers; sub content_length { $_[0]{len} }
package Http; sub headers { $_[0]{h} }
package Slim::Web::HTTP; our %outbuf; sub addHTTPResponse { push @sent, [ ${ $_[2] }, $_[3], $_[4] ] } sub closeHTTPSocket { push @closed, 1 }
package Plugins::MallardHelper::Api; sub reply { push @replied, $_[1]->code }
package Resp; sub new { bless { h => {} }, shift } sub code { $_[0]{code} = $_[1] if @_ > 1; $_[0]{code} } sub content_type { $_[0]{type} = $_[1] if @_ > 1 } sub header { $_[0]{h}{ $_[1] } = $_[2] }
package HC; sub connected { 1 }
package main;
require Plugins::MallardHelper::PhoneFiles;
my $P = 'Plugins::MallardHelper::PhoneFiles';
*Plugins::MallardHelper::Opus::make = sub { push @makes, [@_] };
Plugins::MallardHelper::PhoneFiles::init(undef);
my $run = sub { for (1 .. 50) { my @t = splice @timers; last unless @t; $_->() for @t } };

my $FLAC = 'fLaC' . ("\0" x 60000);
# The download [n] answers: [bytes] written where it saves, the service having said [len] bytes.
my $land = sub {
	my ($n, $bytes, $len) = @_;
	my $d = $downloads[$n] or return;
	open(my $fh, '>', $d->{o}{saveAs}); binmode $fh; print $fh $bytes; close $fh;
	$d->{ok}->(bless { h => bless({ len => $len }, 'Headers') }, 'Http');
};
# The making [n] ends: [ok], having written its Opus when it did.
my $made = sub {   # as Opus.pm: what was written to "<out>.part" renamed to <out> when whole
	my ($n, $ok) = @_; my $m = $makes[$n] or return;
	if ($ok) { if (-e "$m->[2].part") { rename "$m->[2].part", $m->[2] } else { open(my $fh, '>', $m->[2]); print $fh 'OggS' . ('x' x 100); close $fh } }
	$m->[3]->($ok, $ok ? undef : 'step 1 ended 1');
};

# ---- whole or not ------------------------------------------------------------------------------------------------------
my $f = catfile($D, 'w.flac');
my $put = sub { open(my $fh, '>', $f); binmode $fh; print $fh shift; close $fh };
$put->($FLAC); ok('a whole FLAC is whole', !defined Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', length $FLAC));
ok('…when the service said no length too', !defined Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', 0));
ok('cut short: not whole (' . (Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', 2 * length $FLAC) // '') . ')', Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', 2 * length $FLAC));
$put->('<html>Forbidden</html>'); ok('an error page saved as the track: not FLAC', (Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', 0) // '') eq 'not FLAC');
$put->('ID3' . ("\0" x 10) . 'fLaC'); ok('a FLAC with an ID3 tag before it is one', !defined Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', 0));
$put->(''); ok('nothing: not whole', Plugins::MallardHelper::PhoneFiles::wholeWhy($f, 'flc', 0));

# ---- Opus made as it downloads; a failure fetched and made again, once ------------------------------------------------
Plugins::MallardHelper::PhoneFiles::_seen('qobuz-1', 'qobuz://1.flac', 'aa');
my @got; my $calls = 0;
Plugins::MallardHelper::PhoneFiles::prepare('qobuz-1', 1, sub { $calls++; @got = @_ });
ok('the download asked for', @downloads == 1);
ok('…and its Opus begun AS IT DOWNLOADS (fed from the growing file)', @makes == 1 && ref $makes[0][4] eq 'ARRAY' && $makes[0][4][0] =~ /qobuz-1\.flc\.\d+\.part$/);
$land->(0, substr($FLAC, 0, 1000), length $FLAC);   # cut short
ok('a download cut short is not kept as the track', !-e catfile($D, 'mallard-phone', 'src', 'qobuz-1.flc'));
$made->(0, 0);                                      # its making saw it go
ok('the failed making: fetched again from the service, once', @downloads == 2 && @makes == 2 && $calls == 0);
$land->(1, $FLAC, length $FLAC);
ok('the whole download kept', -s catfile($D, 'mallard-phone', 'src', 'qobuz-1.flc'));
$made->(1, 1);
ok('then made: answered once, with its Opus', $calls == 1 && ($got[0] // '') =~ /qobuz-1\.ogg$/ && $got[1] eq 'audio/ogg');

# A lighter bitrate (item 177) is its own file, made at that bitrate: never taken for the 256 kbps one, nor the other way.
ok('the 256 kbps Opus is ready; the 96 not yet', Plugins::MallardHelper::PhoneFiles::ready('qobuz-1', 256) && !Plugins::MallardHelper::PhoneFiles::ready('qobuz-1', 96));
@makes = (); ($calls, @got) = (0);
Plugins::MallardHelper::PhoneFiles::prepare('qobuz-1', 96, sub { $calls++; @got = @_ });
ok('96 kbps: made afresh, at 96, into a file of its own', @makes == 1 && ($makes[0][5] // 0) == 96 && $makes[0][2] =~ /qobuz-1-96\.ogg$/);
$made->(0, 1);
ok('…answered with it', $calls == 1 && ($got[0] // '') =~ /qobuz-1-96\.ogg$/ && Plugins::MallardHelper::PhoneFiles::ready('qobuz-1', 96));
Plugins::MallardHelper::PhoneFiles::prepare('qobuz-1', 1, sub { @got = @_ });
ok('…and 256 kbps still the one it was (1 is 256, as an older phone asks)', @makes == 1 && ($got[0] // '') =~ /qobuz-1\.ogg$/);

Plugins::MallardHelper::PhoneFiles::_seen('qobuz-2', 'qobuz://2.flac', 'aa');
($calls, @got) = (0);
@downloads = (); @makes = ();
Plugins::MallardHelper::PhoneFiles::prepare('qobuz-2', 1, sub { $calls++; @got = @_ });
$land->(0, $FLAC, length $FLAC); $made->(0, 0);
$land->(1, $FLAC, length $FLAC); $made->(1, 0);
ok('failing twice: answered once, with nothing', $calls == 1 && !@got && @downloads == 2);
ok('…and nothing of it kept for the next ask to trip on', !-e catfile($D, 'mallard-phone', 'src', 'qobuz-2.flc'));

Plugins::MallardHelper::PhoneFiles::_seen('qobuz-3', 'qobuz://3.flac', 'aa');
($calls, @got) = (0); @downloads = (); @makes = ();
Plugins::MallardHelper::PhoneFiles::prepare('qobuz-3', 0, sub { $calls++; @got = @_ });
ok('bit-perfect: no Opus made', !@makes);
$land->(0, 'nope', 0);
ok('…a download that isn\'t FLAC: fetched again', @downloads == 2 && $calls == 0);
$land->(1, $FLAC, length $FLAC);
ok('…then the file itself', $calls == 1 && ($got[0] // '') =~ /qobuz-3\.flc$/ && $got[1] eq 'audio/flac');

# ---- a fetch tried again while the first still runs (item 228): each its own file ---------------------------------------
Plugins::MallardHelper::PhoneFiles::_seen('qobuz-16', 'qobuz://16.flac', 'aa');
($calls, @got) = (0); @downloads = (); @makes = ();
Plugins::MallardHelper::PhoneFiles::prepare('qobuz-16', 1, sub { $calls++; @got = @_ });
$made->(0, 0);                                      # its Opus failed part-way, the first download still running
ok('fetched again while the first download runs', @downloads == 2);
ok('…into a file of its own', $downloads[0]{o}{saveAs} ne $downloads[1]{o}{saveAs});
open(my $pf, '>', $downloads[1]{o}{saveAs}); binmode $pf; print $pf substr($FLAC, 0, 20000); close $pf;   # the second, part-way
$downloads[0]{ok}->(bless { h => bless({ len => length $FLAC }, 'Headers') }, 'Http');           # the first ends now
ok('the first one ending leaves the second\'s bytes alone', -s $downloads[1]{o}{saveAs} == 20000 && !-e catfile($D, 'mallard-phone', 'src', 'qobuz-16.flc'));
$land->(1, $FLAC, length $FLAC);
ok('…the second kept whole', -s catfile($D, 'mallard-phone', 'src', 'qobuz-16.flc') == length $FLAC);

# ---- the answer to the phone ------------------------------------------------------------------------------------------
my $answer = sub {
	my $id = shift;
	Plugins::MallardHelper::PhoneFiles::_seen($id, "qobuz://$id.flac", 'aa');
	@downloads = (); @makes = (); @sent = (); @closed = (); @replied = ();
	my $resp = Resp->new;
	Plugins::MallardHelper::PhoneFiles::stream($id, 1, bless({}, 'HC'), $resp);
	return $resp;
};
my $resp = $answer->('qobuz-4');
$run->();
ok('nothing said while nothing is made', !defined $resp->code && !@sent);
my $part = "$makes[0][2].part";
open(my $fh, '>', $part); print $fh 'OggS' . ('x' x 100); close $fh;   # a few bytes only
$run->();
ok('…nor with a few bytes (under 32 KB)', !defined $resp->code);
$land->(0, $FLAC, length $FLAC); unlink $part; $made->(0, 0); $land->(1, $FLAC, length $FLAC); $made->(1, 0);
$run->();
ok('a making that failed before anything was sent: a 502, never "200" and nothing', !@sent && "@replied" eq '502');

$resp = $answer->('qobuz-5');
$part = "$makes[0][2].part";
open($fh, '>', $part); print $fh 'OggS' . ('x' x 50000); close $fh;
$run->();
ok('enough made: the answer begins (200, then the bytes)', ($resp->code // 0) == 200 && @sent >= 2);
$land->(0, $FLAC, length $FLAC); unlink $part; $made->(0, 0);
$run->();
ok('its making failed part-way: the answer CUT SHORT, never ended as if whole', @closed && !grep { $_->[1] == 0 && $_->[2] == 0 } @sent);

$resp = $answer->('qobuz-6');
$part = "$makes[0][2].part";
open($fh, '>', $part); print $fh 'OggS' . ('x' x 50000); close $fh;
$run->();
$land->(0, $FLAC, length $FLAC); $made->(0, 1);
$run->();
ok('made whole: all of it sent, and the answer ended', !@closed && $sent[-1][1] == 0 && $sent[-1][2] == 0 && (length join '', map { $_->[0] } @sent) == 50004);

# item 107: where a track is in Lyrion's queue (the phone played on from its cache and says where it got to)
{
	my $rows = [ { 'playlist index' => 4, id => 101, url => 'file:///m/a.flac' }, { 'playlist index' => 5, id => -77, url => 'qobuz://72235435.flac', remote => 1 },
		{ 'playlist index' => 6, id => 102, url => 'file:///m/b.flac' }, { 'playlist index' => 7, id => 101, url => 'file:///m/a.flac' } ];
	ok('a file by its id, the first from the playing one', (Plugins::MallardHelper::PhoneFiles::queueIndexOf($rows, '101') // -1) == 4);
	ok('a streaming track by its id', (Plugins::MallardHelper::PhoneFiles::queueIndexOf($rows, 'qobuz-72235435') // -1) == 5);
	ok('one the queue hasn\'t: none', !defined Plugins::MallardHelper::PhoneFiles::queueIndexOf($rows, '999'));
	ok('no id: none', !defined Plugins::MallardHelper::PhoneFiles::queueIndexOf($rows, ''));
	my $n = Plugins::MallardHelper::PhoneFiles::namesAhead([ { %{ $rows->[0] }, title => 'Now' }, { %{ $rows->[1] }, title => 'Next', artist => 'A', album => 'B' } ]);
	ok('the tracks ahead with their names (not the playing one)', !$n->{101} && ($n->{'qobuz-72235435'}{title} // '') eq 'Next' && $n->{'qobuz-72235435'}{album} eq 'B');
}

# ---- ONE keep-ahead chain per player (item 227): a newer ask stops the older chain ------------------------------------
{
	my (@prepared, %held);
	local *Plugins::MallardHelper::PhoneFiles::prepare = sub { my ($id, undef, $done) = @_; push @prepared, $id; $held{$id} = $done };
	local *Plugins::MallardHelper::PhoneFiles::_rows = sub { $_[2]->($_[0]{rows}) };
	local *Plugins::MallardHelper::PhoneFiles::idsAhead = sub { [ map { $_->{id} } @{ $_[0] } ] };
	local *Plugins::MallardHelper::PhoneFiles::namesAhead = sub { {} };
	my $c = bless { id => 'ph1', rows => [ map { { id => $_ } } qw(a1 a2 a3) ] }, 'Client';
	Plugins::MallardHelper::PhoneFiles::ahead($c, 3, 0, sub {});
	ok('the first ask: its first track made', "@prepared" eq 'a1');
	$c->{rows} = [ map { { id => $_ } } qw(b1 b2) ];
	Plugins::MallardHelper::PhoneFiles::ahead($c, 2, 0, sub {});   # the queue changed: the phone asks again
	ok('the second ask: its first track made', "@prepared" eq 'a1 b1');
	$held{a1}->();
	ok('the first ask\'s track done: its chain stops (no a2)', "@prepared" eq 'a1 b1');
	$held{b1}->();
	ok('the second chain goes on', "@prepared" eq 'a1 b1 b2');
	$held{b2}->();
	ok('…and ends', "@prepared" eq 'a1 b1 b2');
}

print "\n$pass/" . ($pass + $fail) . " phone-track tests passed.\n";
exit($fail ? 1 : 0);
