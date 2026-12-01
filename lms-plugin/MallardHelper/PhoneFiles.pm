package Plugins::MallardHelper::PhoneFiles;

# THIS PHONE'S TRACKS, KEPT AHEAD BY THE PLUGIN (bug-list item 70, Step 78; owner, PRIORITY: "the plugin pulls the files
# from Qobuz or TIDAL or my local files and transcodes according to the settings in the Mallard app. If I have set five
# tracks caching, the plugin always stays five tracks ahead of the track currently playing … the same if sent
# bit-perfectly"). lib/phonefiles.js + lib/phonestreams.js, done inside Lyrion — and AHEAD: the server made a track when
# the phone asked for it; here every phone that has said how far it caches (and in which form) has that many tracks past
# the playing one made READY, again each time Lyrion moves on (newsong), so the phone's fetch finds them there.
#   ahead($client, $count, $opus, $cb)  the next [count] tracks of the queue, by id ({ id }), in Lyrion's play order
#   serve($id, $opus, $send)            the track to the phone: [send]->(code, file path | undef, content type, why)
#   stream($id, $opus, $client, $resp)  the same, sent AS IT IS MADE (the Opus as the encoder writes it, a streaming track
#                                       as it downloads): the phone plays every track from the plugin (owner, 1 Dec: "it's
#                                       the plugin doing all of it"), not only the ones already made
#   ready($id, $opus)                   whether it is made whole now
# An id is a library track's own (a file Lyrion has) or "qobuz-<n>"/"tidal-<n>" for a streaming track SEEN in a phone's
# queue (its stream asked of the service's own plugin as that phone's player would get it: `mallard stream`, Plugin.pm),
# fetched here — the signed address never leaves Lyrion. Kept in <Lyrion's cache>/mallard-phone (src/ the streaming
# originals, opus/ the Opus made), 2 GB at most, the least recently used going first.

use strict;
use File::Spec::Functions qw(catdir catfile);
use Time::HiRes ();
use Slim::Utils::Prefs;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Opus;

use constant MAX_BYTES => 2 * 1024 * 1024 * 1024;
use constant KNOWN_MAX => 500;
use constant WANT_FOR  => 6 * 3600;   # a phone's ask holds this long without being repeated
use constant WAIT_MAKE => 180;        # a fetch waits this long for its track to be ready

my $log;
my (%known, @knownOrder);   # stream id → { url, player }
my %want;                   # player id → { count, opus, at, gen }
my %ready;                  # "id:opus|orig" → [ waiting senders ] while being made
my %grow;                   # "id:opus|orig" → { path, type }: the file being written while it is made (readable as it grows)
my $dir;

sub init {
	$log = shift;
	my $base = preferences('server')->get('cachedir') || Slim::Utils::Prefs::dir();
	if (defined $base && length $base) { $dir = catdir($base, 'mallard-phone'); mkdir $dir; mkdir catdir($dir, 'opus'); mkdir catdir($dir, 'src') }
	# Whatever moves the window: a new track (newsong; open when Lyrion starts streaming one), a jump, and the queue's own
	# changes (what comes next after the playing one is a different list then).
	Slim::Control::Request::subscribe(\&_moved, [['playlist'], [qw(newsong open jump index move delete addtracks loadtracks inserttracks shuffle clear zap)]]);
}

# ---- pure ---------------------------------------------------------------------------------------------------------------
# A queue row's streaming track: (id here, Lyrion's address), or () (lib/phonestreams.js streamOf).
sub streamOf {
	my $url = '' . (shift // '');
	return ("qobuz-$1", $url) if $url =~ m{^qobuz://(\d+)\.(?:flac|mp3)$}i;
	return ("tidal-$1", $url) if $url =~ m{^(?:tidal|wimp)://(\d+)(?:\.\w+)?$}i;
	return ();
}
sub isStreamId { (shift // '') =~ /^(?:qobuz|tidal)-\d+$/ ? 1 : 0 }
# Whether streaming track [id] was seen in a phone's queue (only those can be fetched).
sub known { my $id = shift // ''; isStreamId($id) && $known{$id} ? 1 : 0 }
# A row that is a library FILE: its id, else undef (lib/phonefiles.js own).
sub own {
	my $row = shift;
	return undef unless ref $row eq 'HASH' && defined $row->{id} && "$row->{id}" =~ /^\d+$/;
	return undef if $row->{remote} && $row->{remote} ne '0';
	return undef if defined $row->{url} && length $row->{url} && $row->{url} !~ /^file:/i;
	return '' . $row->{id};
}
# The ids of [rows] after the first (the playing one), each once: a file's, else a streaming track's (remembered for
# [player]). [seen] is called for each streaming one.
sub idsAhead {
	my ($rows, $seen) = @_;
	my (%had, @out);
	for my $row (@{ $rows || [] }[1 .. $#{ $rows || [] }]) {
		next unless ref $row eq 'HASH';
		my $id = own($row);
		unless (defined $id) { my ($sid, $url) = streamOf($row->{url}); if (defined $sid) { $seen->($sid, $url); $id = $sid } }
		next if !defined $id || $had{$id}++;
		push @out, $id;
	}
	return \@out;
}
# A streaming answer's MIME as Lyrion's content type, for its decoder (flc, mp3, mp4).
sub typeOfMime {
	my $m = lc(shift // '');
	return 'flc' if $m =~ /flac/;
	return 'mp3' if $m =~ /mpeg|mp3/;
	return 'mp4' if $m =~ /mp4|m4a|aac/;
	return undef;
}
my %MIME = (flc => 'audio/flac', mp3 => 'audio/mpeg', mp4 => 'audio/mp4', alc => 'audio/mp4', aac => 'audio/aac', wav => 'audio/wav',
	aif => 'audio/aiff', ogg => 'audio/ogg', ops => 'audio/ogg', wvp => 'audio/x-wavpack', dsf => 'audio/x-dsf', dff => 'audio/x-dff', ape => 'audio/x-ape');
sub mimeOf { $MIME{ lc(shift // '') } || 'application/octet-stream' }

# ---- the tracks -----------------------------------------------------------------------------------------------------------
sub _seen {
	my ($id, $url, $player) = @_;
	@knownOrder = grep { $_ ne $id } @knownOrder;
	push @knownOrder, $id; $known{$id} = { url => $url, player => $player };
	delete $known{ shift @knownOrder } while @knownOrder > KNOWN_MAX;
}

# Which track Lyrion is streaming to the relay player [client] (Relay.pm, at its strm s): [cb]->(id, start ms, ready) —
# its id (a file's, or a streaming track's, remembered so the phone may fetch it), where in it Lyrion starts (a seek, or
# Lyrion's resume-by-restart: seekdata's timeOffset), and whether it is made whole in the form the phone keeps; undef
# for no track, or a start Lyrion names only by a byte offset (no time to start the phone at). Read from Lyrion's own
# streaming song. The phone plays it BY ITS ID from the plugin (stream), and the playing track is made here too, not
# only the ones ahead.
sub identify {
	my ($client, $fresh, $cb) = @_;
	my $song = eval { $client->streamingSong };
	my $track = $song && eval { $song->currentTrack };
	return $cb->(undef) unless $track;
	my $seek = eval { $song->seekdata };
	my $startMs = 0;
	if (ref $seek eq 'HASH' && ($seek->{timeOffset} || $seek->{sourceStreamOffset} || $seek->{restartOffset})) {
		return $cb->(undef) unless $seek->{timeOffset} && $seek->{timeOffset} > 0;
		$startMs = int(1000 * $seek->{timeOffset});
	}
	my $url = eval { $track->url } // '';
	my $tid = eval { $track->id };
	my $id = own({ id => $tid, url => $url, remote => eval { $track->remote } ? 1 : 0 });
	if (!defined $id) { my ($sid, $surl) = streamOf($url); if ($sid) { _seen($sid, $surl, $client->id); $id = $sid } }
	return $cb->(undef) unless defined $id;
	my $w = $want{ $client->id };
	my $opus = $w ? $w->{opus} : 1;
	my $isReady = ready($id, $opus);
	prepare($id, $opus, sub {}) if $w && !$isReady;   # the playing one too (the phone fetches it as it is made)
	$cb->($id, $startMs, $isReady);
}

# Whether track [id] is made whole now in its form ([opus], else the original).
sub ready {
	my ($id, $opus) = @_;
	return 0 unless defined $id && $dir;
	return -s catfile($dir, 'opus', "$id.ogg") ? 1 : 0 if $opus;
	if ($id =~ /^\d+$/) { my $t = eval { Slim::Schema->find('Track', $id) }; my $p = $t && !$t->remote ? Slim::Utils::Misc::pathFromFileURL($t->url) : undef; return $p && -f $p ? 1 : 0 }
	for my $type (qw(flc mp3 mp4)) { return 1 if -s catfile($dir, 'src', "$id.$type") }
	return 0;
}

sub ahead {
	my ($client, $count, $opus, $cb) = @_;
	my $n = int($count || 0); $n = 0 if $n < 0; $n = 50 if $n > 50;
	return $cb->([]) unless $client && $n;
	my $player = $client->id;
	my $w = $want{$player} = { count => $n, opus => ($opus ? 1 : 0), at => time(), gen => (($want{$player} || {})->{gen} || 0) + 1 };
	_rows($client, $n + 1, sub {
		my $ids = idsAhead(shift, sub { _seen(@_, $player) });
		$cb->([ map { +{ id => $_ } } @$ids ]);
		_keep($w, $ids);
	});
}

sub _rows { my ($client, $n, $cb) = @_; Plugins::MallardHelper::Ask::ask($client, ['status', '-', $n, 'tags:u'], sub { my $r = shift; $cb->($r && ref $r->{playlist_loop} eq 'ARRAY' ? $r->{playlist_loop} : []) }) }

# Lyrion moved on (or the queue changed) for a phone that asked: its tracks ahead made ready again, once the burst of
# events has settled (the owner's "always stays N ahead").
sub _moved {
	my $client = shift->client or return;
	my $id = $client->id;
	my $w = $want{$id} or return;
	return delete $want{$id} if time() - $w->{at} > WANT_FOR;
	Slim::Utils::Timers::killTimers($id, \&_again);
	Slim::Utils::Timers::setTimer($id, Time::HiRes::time() + 1, \&_again);
}
sub _again {
	my $id = shift;
	my $w = $want{$id} or return;
	my $client = Slim::Player::Client::getClient($id) or return;
	$w->{gen}++;
	_rows($client, $w->{count} + 1, sub { _keep($w, idsAhead(shift, sub { _seen(@_, $id) })) });
}

# [ids] made ready one at a time, in order (a small server can't make five Opus at once); a newer ask supersedes it.
sub _keep {
	my ($w, $ids) = @_;
	my $gen = $w->{gen};
	my @todo = @$ids;
	my $next; $next = sub {
		my $id = shift @todo;
		return undef $next if !defined $id || $w->{gen} != $gen;
		prepare($id, $w->{opus}, sub { $next->() if $next });
	};
	$next->();
}

# Where a track's original is: (path, type) to [cb], or () when it isn't here (a streaming one: fetched first).
sub _original {
	my ($id, $cb) = @_;
	if ($id =~ /^\d+$/) {
		my $t = eval { Slim::Schema->find('Track', $id) };
		return $cb->() unless $t && !$t->remote;
		my $path = Slim::Utils::Misc::pathFromFileURL($t->url);
		return $cb->() unless $path && -f $path;
		return $cb->($path, $t->content_type);
	}
	my $k = $known{$id} or return $cb->();
	for my $type (qw(flc mp3 mp4)) { my $f = catfile($dir, 'src', "$id.$type"); return $cb->($f, $type) if -s $f }
	my $client = Slim::Player::Client::getClient($k->{player}) or return $cb->();
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'stream', "url:$k->{url}"], sub {
		my $r = shift;
		my $type = $r ? typeOfMime($r->{mime}) : undef;
		return $cb->() unless $r && $r->{stream_url} && $r->{stream_url} =~ m{^https?://} && $type;
		my $f = catfile($dir, 'src', "$id.$type");
		$grow{"$id:orig"} = { path => "$f.part", type => mimeOf($type) };   # readable as it downloads (stream)
		Slim::Networking::SimpleAsyncHTTP->new(
			sub { delete $grow{"$id:orig"}; if (-s "$f.part" && rename("$f.part", $f)) { _prune(); $cb->($f, $type) } else { unlink "$f.part"; $cb->() } },
			sub { delete $grow{"$id:orig"}; $log->warn("mallard phone: $id not fetched: $_[1]") if $log; unlink "$f.part"; $cb->() },
			{ saveAs => "$f.part", timeout => 120 })->get($r->{stream_url});
	}, 25);
}

# Make track [id] ready in its form ([opus] or the original); [done]->(path, content type) or ->() when it can't be.
sub prepare {
	my ($id, $opus, $done) = @_;
	my $key = "$id:" . ($opus ? 'opus' : 'orig');
	my $out = catfile($dir, 'opus', "$id.ogg");
	if ($opus && -s $out) { utime(undef, undef, $out); return $done->($out, 'audio/ogg') }
	if (my $waiting = $ready{$key}) { push @$waiting, $done; return }
	my $waiting = $ready{$key} = [$done];
	my $finish = sub { delete $ready{$key}; delete $grow{$key}; $_->(@_) for @$waiting };
	_original($id, sub {
		my ($path, $type) = @_;
		return $finish->() unless $path;
		return $finish->($path, mimeOf($type)) unless $opus;
		return $finish->() unless Plugins::MallardHelper::Opus::canMake($type);
		$grow{$key} = { path => "$out.part", type => 'audio/ogg' };   # Opus.pm writes "<out>.part", renamed when whole
		Plugins::MallardHelper::Opus::make($type, $path, $out, sub { if (shift) { _prune(); $finish->($out, 'audio/ogg') } else { $log->warn("mallard phone: no Opus for $id") if $log; $finish->() } });
	});
}

# Track [id] for the phone: ready now, or once made (WAIT_MAKE at most). [send]->(code, path, type, why).
sub serve {
	my ($id, $opus, $send) = @_;
	return $send->(400, undef, undef, 'track id required') unless defined $id && ($id =~ /^\d+$/ || isStreamId($id));
	return $send->(404, undef, undef, "This track can't be fetched ahead: it isn't in a phone's queue") if isStreamId($id) && !$known{$id};
	my $answered = 0;
	my $key = 'mallard-phone-' . $id . ($opus ? 'o' : '') . Time::HiRes::time();
	my $late = sub { return if $answered++; $send->(503, undef, undef, 'The track is still being made: ask again') };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + WAIT_MAKE, $late);
	prepare($id, $opus, sub {
		my ($path, $type) = @_;
		return if $answered++;
		Slim::Utils::Timers::killTimers($key, $late);
		$path ? $send->(200, $path, $type) : $send->(502, undef, undef, $opus ? "Couldn't make the track's Opus" : "Lyrion hasn't the track");
	});
}

# Track [id] sent to the phone AS IT IS MADE ([httpClient], [response]: the route's own, Api.pm __raw): the made file
# once whole, else the growing one — the Opus as the encoder writes it, a streaming original as it downloads — a piece at
# a time as the phone takes it (never more than STREAM_QUEUE waiting in Lyrion's output), closed when it is all sent.
# Its length isn't known while it grows, so a Range (a seek) is answered by serve once it is whole.
use constant STREAM_QUEUE => 512 * 1024;
use constant STREAM_PIECE => 256 * 1024;
sub stream {
	my ($id, $opus, $httpClient, $response) = @_;
	my $key = "$id:" . ($opus ? 'opus' : 'orig');
	my ($final, $sent, $headed, $began) = (undef, 0, 0, time());
	prepare($id, $opus, sub { my ($path, $type) = @_; $final = [ $path // '', $type // '' ] });
	my $tick; $tick = sub {
		return undef $tick unless $httpClient->connected;
		my ($path, $type) = $final && $final->[0] ? @$final : $grow{$key} ? @{ $grow{$key} }{qw(path type)} : ();
		if (!$headed) {
			if ($final && !$final->[0] || (!$path && time() - $began > WAIT_MAKE)) {
				$response->code($final ? 502 : 503);
				$response->content_type('application/json; charset=utf-8');
				$response->header('Connection' => 'close');
				my $b = '{"error":"' . ($final ? ($opus ? "Couldn't make the track's Opus" : "Lyrion hasn't the track") : 'The track is still being made: ask again') . '"}';
				Plugins::MallardHelper::Api::reply($httpClient, $response, \$b);
				return undef $tick;
			}
			return Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.2, $tick) unless $path;
			$response->code(200);
			$response->content_type($type);
			$response->header('Cache-Control' => 'no-store, no-transform');
			$response->header('X-Content-Type-Options' => 'nosniff');
			$response->header('Connection' => 'close');
			my $none = '';
			Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$none, 1, 1);
			$headed = 1;
		}
		my $queued = 0;
		$queued += $_->{length} - $_->{offset} for @{ $Slim::Web::HTTP::outbuf{$httpClient} || [] };
		my $got = 0;
		if ($queued < STREAM_QUEUE) {
			(my $whole = $path) =~ s/\.part$//;
			my $from = -e $path ? $path : $whole;   # renamed under us once whole: the same bytes, at the same place
			if (open(my $fh, '<', $from)) {
				binmode $fh;
				seek($fh, $sent, 0);
				$got = read($fh, my $buf, STREAM_PIECE) || 0;
				close $fh;
				if ($got) { $sent += $got; Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$buf, 0, 1) }
			}
		}
		if (!$got && $final && ($final->[0] eq '' || $sent >= (-s $final->[0] || 0))) {   # all of it sent (or the making failed: cut short)
			my $none = '';
			Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$none, 0, 0);
			return undef $tick;
		}
		Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + ($got ? 0.01 : 0.1), $tick);
	};
	$tick->();
	return 1;
}

# The kept files within MAX_BYTES, the least recently used first out.
sub _prune {
	my @f;
	for my $sub (qw(opus src)) {
		my $d = catdir($dir, $sub);
		opendir(my $dh, $d) or next;
		for my $n (readdir $dh) { next if $n =~ /^\.|\.part$/; my $p = catfile($d, $n); my @s = stat $p or next; push @f, [ $p, $s[7], $s[9] ] }
		closedir $dh;
	}
	my $total = 0; $total += $_->[1] for @f;
	for my $f (sort { $a->[2] <=> $b->[2] } @f) { last if $total <= MAX_BYTES; unlink $f->[0]; $total -= $f->[1] }
}

1;
