package Plugins::MallardHelper::PhoneFiles;

# THIS PHONE'S TRACKS, KEPT AHEAD BY THE PLUGIN (bug-list item 70, Step 78; owner, PRIORITY: "the plugin pulls the files
# from Qobuz or TIDAL or my local files and transcodes according to the settings in the Mallard app. If I have set five
# tracks caching, the plugin always stays five tracks ahead of the track currently playing … the same if sent
# bit-perfectly"). lib/phonefiles.js + lib/phonestreams.js, done inside Lyrion — and AHEAD: the server made a track when
# the phone asked for it; here every phone that has said how far it caches (and in which form) has that many tracks past
# the playing one made READY, again each time Lyrion moves on (newsong), so the phone's fetch finds them there.
# [opus] is the form: 0 the original, else the Opus bitrate (256, 128 or 96 — item 177; 1 is 256).
#   ahead($client, $count, $opus, $cb)  the next [count] tracks of the queue, by id ({ id }), in Lyrion's play order
#   serve($id, $opus, $send)            the track to the phone: [send]->(code, file path | undef, content type, why)
#   stream($id, $opus, $client, $resp)  the same, sent AS IT IS MADE (the Opus as the encoder writes it, a streaming track
#                                       as it downloads): the phone plays every track from the plugin (owner, 1 Dec: "it's
#                                       the plugin doing all of it"), not only the ones already made
#   ready($id, $opus)                   whether it is made whole now
# An id is a library track's own (a file Lyrion has) or "qobuz-<n>"/"tidal-<n>" for a streaming track SEEN in a phone's
# queue (its stream asked of the service's own plugin as that phone's player would get it: `mallard stream`, Plugin.pm),
# fetched here — the signed address never leaves Lyrion. Kept in <Lyrion's cache>/mallard-phone (src/ the streaming
# originals, opus/ the Opus made: <id>.ogg at 256 kbps, <id>-128.ogg, <id>-96.ogg), 2 GB at most, the least recently used going first.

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
# THE OPUS FILES' FOLDER (item 184): "opus-f64" since they are made in 64-bit float (Opus.pm); the old "opus" folder's files,
# made the SoX way, are let go at start, so every track is made again the new way when it is next asked for.
use constant OPUS_DIR => 'opus-f64';

my $log;
my (%known, @knownOrder);   # stream id → { url, player }
my %want;                   # player id → { count, opus, at, gen }
my %ready;                  # "id:<form>" (Opus::form) → [ waiting senders ] while being made
my %grow;                   # "id:<form>" → { path, type, gen }: the file being written while it is made (readable as it grows)
my $GEN = 0;                # each growing file's own number: an answer begun on one never goes on with another
my $dir;

sub init {
	$log = shift;
	my $base = preferences('server')->get('cachedir') || Slim::Utils::Prefs::dir();
	if (defined $base && length $base) { $dir = catdir($base, 'mallard-phone'); mkdir $dir; mkdir catdir($dir, OPUS_DIR); mkdir catdir($dir, 'src'); _retire(); _partsGone() }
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
# A streaming track's source as fetched here, of [type] (flc, mp3, mp4): its signal path reads it (ApiSignal.pm).
sub srcFile { my ($id, $type) = @_; defined $dir ? catfile($dir, 'src', "$id.$type") : undef }
# Track [id]'s Opus file at [kbps] (256 keeps the name it always had: a download asks for 256 too).
sub opusFile {
	my ($id, $kbps) = @_;
	my $b = Plugins::MallardHelper::Opus::bitrate($kbps);
	return catfile($dir, OPUS_DIR, $b == 256 ? "$id.ogg" : "$id-$b.ogg");
}
sub _retire {
	my $old = catdir($dir, 'opus');
	opendir(my $dh, $old) or return;
	unlink map { catfile($old, $_) } grep { !/^\.\.?$/ } readdir $dh;
	closedir $dh;
	rmdir $old;
}
# Downloads a restart cut short (each has its own "<file>.<n>.part" since item 228): nothing will finish them.
sub _partsGone {
	my $src = catdir($dir, 'src');
	opendir(my $dh, $src) or return;
	unlink map { catfile($src, $_) } grep { /\.part\z/ } readdir $dh;
	closedir $dh;
}
sub _key { my ($id, $opus) = @_; "$id:" . Plugins::MallardHelper::Opus::form($opus) }
# Its Lyrion address, when seen (item 144: the phone's list handed to a room).
sub knownUrl { my $id = shift // ''; isStreamId($id) && $known{$id} ? $known{$id}{url} : undef }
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
# Each track's names among [rows] after the playing one, by the id idsAhead gives it: { id => { title, artist, album } }.
sub namesAhead {
	my $rows = shift;
	my %out;
	for my $row (@{ ref $rows eq 'ARRAY' ? $rows : [] }[1 .. $#{ ref $rows eq 'ARRAY' ? $rows : [] }]) {
		next unless ref $row eq 'HASH';
		my $id = own($row);
		($id) = streamOf($row->{url}) unless defined $id;
		next if !defined $id || $out{$id};
		$out{$id} = { map { ($_ => '' . ($row->{$_} // '')) } qw(title artist album) };
	}
	return \%out;
}

# Where track [id] is in Lyrion's queue (item 107: the phone played on from its cache while Lyrion couldn't be reached, and
# says where it got to): among [rows] (`status -`, the playing one first), the first whose file id, else streaming id, is
# [id]; its `playlist index`, or undef when the queue hasn't it.
sub queueIndexOf {
	my ($rows, $id) = @_;
	return undef unless defined $id && length $id;
	for my $row (@{ ref $rows eq 'ARRAY' ? $rows : [] }) {
		next unless ref $row eq 'HASH' && defined $row->{'playlist index'};
		my $rid = own($row);
		($rid) = streamOf($row->{url}) unless defined $rid;
		return 0 + $row->{'playlist index'} if defined $rid && $rid eq $id;
	}
	return undef;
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
# A streaming track named in the phone's own list (ApiPhoneList.pm, away): fetchable by its id from now on.
sub register { my ($id, $url) = @_; _seen($id, $url, undef) if isStreamId($id) && defined $url && length $url }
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
	my $opus = $w ? $w->{opus} : 256;
	my $isReady = ready($id, $opus);
	prepare($id, $opus, sub {}) if $w && !$isReady;   # the playing one too (the phone fetches it as it is made)
	$cb->($id, $startMs, $isReady);
}

# Whether track [id] is made whole now in its form ([opus], else the original).
sub ready {
	my ($id, $opus) = @_;
	return 0 unless defined $id && $dir;
	return -s opusFile($id, $opus) ? 1 : 0 if $opus;
	if ($id =~ /^\d+$/) { my $t = eval { Slim::Schema->find('Track', $id) }; my $p = $t && !$t->remote ? Slim::Utils::Misc::pathFromFileURL($t->url) : undef; return $p && -f $p ? 1 : 0 }
	for my $type (qw(flc mp3 mp4)) { return 1 if -s catfile($dir, 'src', "$id.$type") }
	return 0;
}

sub ahead {
	my ($client, $count, $opus, $cb) = @_;
	my $n = int($count || 0); $n = 0 if $n < 0; $n = 50 if $n > 50;
	return $cb->([]) unless $client && $n;
	my $player = $client->id;
	# the player's ONE want, changed in place (item 227): a new hash each ask left the older chain checking a gen nothing
	# moved again, so every ask added a chain making tracks the queue no longer held
	my $w = $want{$player} ||= { player => $player, gen => 0 };
	@$w{qw(count opus at)} = ($n, ($opus ? Plugins::MallardHelper::Opus::bitrate($opus) : 0), time());
	$w->{gen}++;
	_rows($client, $n + 1, sub {
		my $rows = shift;
		my $ids = idsAhead($rows, sub { _seen(@_, $player) });
		my $names = namesAhead($rows);   # what Now playing says of each while the phone plays on by itself (item 107)
		$cb->([ map { +{ id => $_, %{ $names->{$_} || {} } } } @$ids ]);
		_keep($w, $ids);
	});
}

sub _rows { my ($client, $n, $cb) = @_; Plugins::MallardHelper::Ask::ask($client, ['status', '-', $n, 'tags:ual'], sub { my $r = shift; $cb->($r && ref $r->{playlist_loop} eq 'ARRAY' ? $r->{playlist_loop} : []) }) }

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

# [ids] made ready one at a time, in order (a small server can't make five Opus at once); a newer ask supersedes it, and
# a want let go (WANT_FOR) ends it.
sub _keep {
	my ($w, $ids) = @_;
	my $gen = $w->{gen};
	my @todo = @$ids;
	my $next; $next = sub {
		my $id = shift @todo;
		return undef $next if !defined $id || $w->{gen} != $gen || !$want{ $w->{player} } || $want{ $w->{player} } != $w;
		prepare($id, $w->{opus}, sub { $next->() if $next });
	};
	$next->();
}

# Where a track's original is: (path, type) to [cb], or () when it isn't here (a streaming one: fetched first). [early]
# ->(part, final, type), when given, is called as a streaming download BEGINS, so its Opus can be made as it arrives.
# A download is kept only when it is whole — as long as the service said, a FLAC starting as one — else it is let go,
# never kept as the track (one cut short was kept, and every later try failed on it at once).
sub _original {
	my ($id, $cb, $early) = @_;
	if ($id =~ /^\d+$/) {
		my $t = eval { Slim::Schema->find('Track', $id) };
		return $cb->() unless $t && !$t->remote;
		my $path = Slim::Utils::Misc::pathFromFileURL($t->url);
		return $cb->() unless $path && -f $path;
		return $cb->($path, $t->content_type);
	}
	my $k = $known{$id} or return $cb->();
	for my $type (qw(flc mp3 mp4)) { my $f = catfile($dir, 'src', "$id.$type"); return $cb->($f, $type) if -s $f }
	# the player that saw it, else any (a track of the phone's own list, away, was seen by no player)
	my $client = (defined $k->{player} && Slim::Player::Client::getClient($k->{player})) || Plugins::MallardHelper::ApiStreamingLib::player() or return $cb->();
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'stream', "url:$k->{url}"], sub {
		my $r = shift;
		my $type = $r ? typeOfMime($r->{mime}) : undef;
		unless ($r && $r->{stream_url} && $r->{stream_url} =~ m{^https?://} && $type) { _note('warn', "$id: the service gave no stream"); return $cb->() }
		my $f = catfile($dir, 'src', "$id.$type");
		my $began = Time::HiRes::time();
		# EACH DOWNLOAD ITS OWN FILE (item 228): a fetch tried again while the first still runs (its Opus failed part-way and
		# the track is fetched afresh) shared "<file>.part" with it — the first one's end then judged, kept or deleted the
		# second's bytes. Only the download that still owns the "growing" entry clears it.
		my $gen = ++$GEN;
		my $part = "$f.$gen.part";
		$grow{"$id:orig"} = { path => $part, type => mimeOf($type), gen => $gen };   # readable as it downloads (stream)
		my $mine = sub { delete $grow{"$id:orig"} if $grow{"$id:orig"} && $grow{"$id:orig"}{gen} == $gen };
		Slim::Networking::SimpleAsyncHTTP->new(
			sub {
				my $http = shift;
				$mine->();
				my $want = eval { $http->headers->content_length } || 0;
				my $why = wholeWhy($part, $type, $want);
				if (!$why && rename($part, $f)) { _note('info', sprintf('%s fetched (%d MB in %.1f s)', $id, (-s $f) / 1048576, Time::HiRes::time() - $began)); _prune(); return $cb->($f, $type) }
				_note('warn', "$id fetched but not kept: " . ($why || "couldn't keep it")); unlink $part; $cb->();
			},
			sub { $mine->(); _note('warn', "$id not fetched: $_[1]"); unlink $part; $cb->() },
			{ saveAs => $part, timeout => 120 })->get($r->{stream_url});
		$early->($part, $f, $type) if $early;
	}, 25);
}

# Why a downloaded [file] of [type] isn't the whole track, or undef when it is: as long as the service said ([want]
# bytes, when it said), and a FLAC begins as one (fLaC, or an ID3 tag before it) — not an error page saved as the track.
sub wholeWhy {
	my ($file, $type, $want) = @_;
	my $have = -s $file || 0;
	return 'nothing came' unless $have;
	return "$have of $want bytes came" if $want && $have != $want;
	if (lc($type // '') eq 'flc') {
		open(my $fh, '<', $file) or return "can't read it";
		binmode $fh; read($fh, my $head, 4); close $fh;
		return 'not FLAC' unless defined $head && ($head eq 'fLaC' || substr($head, 0, 3) eq 'ID3');
	}
	return undef;
}

# A streaming track's kept files let go (its download, its Opus), so the next ask fetches it afresh.
sub _forget {
	my $id = shift;
	return unless isStreamId($id) && $dir;
	unlink catfile($dir, 'src', "$id.$_") for qw(flc mp3 mp4);
	unlink opusFile($id, $_) for 256, 128, 96;
}

# A line for the plugin's diagnostic log (while it is on), and Lyrion's log for what went wrong.
sub _note {
	my ($level, $text) = @_;
	$log->warn("mallard phone: $text") if $log && $level eq 'warn';
	eval { Plugins::MallardHelper::ApiDiagnostics::line($level, 'phone', $text) if Plugins::MallardHelper::ApiDiagnostics::on() };
}

# Make track [id] ready in its form ([opus] or the original); [done]->(path, content type) or ->() when it can't be. A
# streaming track's Opus is made AS IT DOWNLOADS where it can be (Opus::canFeed: the first track plays at once). One that
# couldn't be made is fetched again from the service and made again, once ([again]): what was downloaded may be what
# was wrong, and it is let go either way.
sub prepare {
	my ($id, $opus, $done, $again) = @_;
	my $key = _key($id, $opus);
	my $out = opusFile($id, $opus);
	if ($opus && -s $out) { utime(undef, undef, $out); return $done->($out, 'audio/ogg') }
	if (my $waiting = $ready{$key}) { push @$waiting, $done; return }
	my $waiting = $ready{$key} = [$done];
	my $began = Time::HiRes::time();
	my $finish = sub { delete $ready{$key}; delete $grow{$key}; $_->(@_) for @$waiting };
	my $retry = sub {
		my $why = shift;
		_note('warn', ($opus ? "no Opus for $id" : "no file for $id") . ($why ? ": $why" : '') . (!$again && isStreamId($id) ? '; fetching it again' : ''));
		_forget($id);
		return $finish->() if $again || !isStreamId($id);
		delete $ready{$key}; delete $grow{$key};
		prepare($id, $opus, sub { $_->(@_) for @$waiting }, 1);
	};
	my $made = sub {
		my ($ok, $why) = @_;
		return $retry->($why) unless $ok;
		_note('info', sprintf('%s made Opus in %.1f s', $id, Time::HiRes::time() - $began));
		_prune();
		$finish->($out, 'audio/ogg');
	};
	my $started = 0;
	my $start = sub {
		my ($type, $path, $feed) = @_;
		return if $started++;
		return $retry->("Lyrion can't make Opus of $type") unless Plugins::MallardHelper::Opus::canMake($type);
		$grow{$key} = { path => "$out.part", type => 'audio/ogg', gen => ++$GEN };   # Opus.pm writes "<out>.part", renamed when whole
		Plugins::MallardHelper::Opus::make($type, $path, $out, $made, $feed, $opus);
	};
	_original($id, sub {
		my ($path, $type) = @_;
		return if $started;   # made as it downloaded: that making says how it went
		return $retry->('the track didn\'t come') unless $path;
		return $finish->($path, mimeOf($type)) unless $opus;
		$start->($type, $path);
	}, $opus ? sub { my ($part, $final, $type) = @_; $start->($type, undef, [ $part, $final ]) if Plugins::MallardHelper::Opus::canFeed($type) } : undef);
}

# Track [id] for the phone: ready now, or once made (WAIT_MAKE at most). [send]->(code, path, type, why).
sub serve {
	my ($id, $opus, $send) = @_;
	return $send->(400, undef, undef, 'track id required') unless defined $id && ($id =~ /^\d+$/ || isStreamId($id));
	return $send->(404, undef, undef, "This track can't be fetched ahead: it isn't in a phone's queue") if isStreamId($id) && !$known{$id};
	my $answered = 0;
	my $key = 'mallard-phone-' . $id . ($opus ? 'o' . Plugins::MallardHelper::Opus::bitrate($opus) : '') . Time::HiRes::time();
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
use constant HEAD_BYTES   => 32 * 1024;   # what a growing file holds before the answer begins
sub stream {
	my ($id, $opus, $httpClient, $response) = @_;
	my $key = _key($id, $opus);
	my ($final, $sent, $headed, $began, $hgen) = (undef, 0, 0, time(), 0);
	prepare($id, $opus, sub { my ($path, $type) = @_; $final = [ $path // '', $type // '' ] });
	my $tick; $tick = sub {
		return undef $tick unless $httpClient->connected;
		my ($path, $type) = $final && $final->[0] ? @$final : $grow{$key} ? @{ $grow{$key} }{qw(path type)} : ();
		# Begun on a growing file that has since been let go (its making failed, and is being tried again): cut short.
		if ($headed && $hgen && !$final && (!$grow{$key} || $grow{$key}{gen} != $hgen)) { eval { Slim::Web::HTTP::closeHTTPSocket($httpClient) }; return undef $tick }
		if (!$headed) {
			if ($final && !$final->[0] || (!$path && time() - $began > WAIT_MAKE)) {
				$response->code($final ? 502 : 503);
				$response->content_type('application/json; charset=utf-8');
				$response->header('Connection' => 'close');
				my $b = '{"error":"' . ($final ? ($opus ? "Couldn't make the track's Opus" : "Lyrion hasn't the track") : 'The track is still being made: ask again') . '"}';
				Plugins::MallardHelper::Api::reply($httpClient, $response, \$b);
				return undef $tick;
			}
			# Nothing said until there is something to send (or the track is made): a making that fails before then is a 502,
			# never "200" and no audio — which the phone's cache took for the whole track and kept (2 Dec).
			return Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.2, $tick) unless $path && ($final || (-s $path || 0) >= HEAD_BYTES);
			$response->code(200);
			$response->content_type($type);
			$response->header('Cache-Control' => 'no-store, no-transform');
			$response->header('X-Content-Type-Options' => 'nosniff');
			$response->header('Connection' => 'close');
			my $none = '';
			Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$none, 1, 1);
			$headed = 1;
			$hgen = $final ? 0 : $grow{$key}{gen};
		}
		my $queued = 0;
		$queued += $_->{length} - $_->{offset} for @{ $Slim::Web::HTTP::outbuf{$httpClient} || [] };
		my $got = 0;
		if ($queued < STREAM_QUEUE) {
			(my $whole = $path) =~ s/(?:\.\d+)?\.part$//;
			my $from = -e $path ? $path : $whole;   # renamed under us once whole: the same bytes, at the same place
			if (open(my $fh, '<', $from)) {
				binmode $fh;
				seek($fh, $sent, 0);
				$got = read($fh, my $buf, STREAM_PIECE) || 0;
				close $fh;
				if ($got) { $sent += $got; Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$buf, 0, 1) }
			}
		}
		if (!$got && $final && $final->[0] eq '') {   # the making failed part-way: the answer CUT SHORT, never ended as if whole
			eval { Slim::Web::HTTP::closeHTTPSocket($httpClient) };
			return undef $tick;
		}
		if (!$got && $final && $sent >= (-s $final->[0] || 0)) {   # all of it sent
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
	for my $sub (OPUS_DIR, 'src') {
		my $d = catdir($dir, $sub);
		opendir(my $dh, $d) or next;
		for my $n (readdir $dh) { next if $n =~ /^\.|\.part$/; my $p = catfile($d, $n); my @s = stat $p or next; push @f, [ $p, $s[7], $s[9] ] }
		closedir $dh;
	}
	my $total = 0; $total += $_->[1] for @f;
	for my $f (sort { $a->[2] <=> $b->[2] } @f) { last if $total <= MAX_BYTES; unlink $f->[0]; $total -= $f->[1] }
}

1;
