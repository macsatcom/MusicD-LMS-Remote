package Plugins::MallardHelper::Relay;

# A PHONE AS LYRION'S PLAYER, FROM INSIDE LYRION (bug-list item 70, Step 78c; = lib/relayplayer.js). The server ran a
# Slimproto player of its own per phone; the plugin runs the same player in Lyrion's own loop: a client socket to this
# Lyrion's Slimproto port that says HELO with the phone's MAC, answers strm, and on `strm s` fetches the track's bytes
# from this Lyrion's web port as its request says, spooled to a file, offered to the phone as one item of a playlist.
# What Lyrion sees is a player like any other: STMc/STMs/STMd/STMt with the phone's own position.
# THE ORDERING TRAP (Lyrion 9.2's StreamingController): a DSCO or STMd that reaches Lyrion while it is BUFFERING — after a
# fresh strm s, before the first STMs — makes it mark the song playing before a sound is made, and the phone's later STMs
# is then taken for the NEXT track. So for a track that starts playback, both are held until the phone says it started,
# then sent STMs, DSCO, STMd. A track queued behind one playing sends them as soon as it is fully read.
# Every socket is non-blocking and registered "idle" (it runs while Lyrion is busy in a scan, as its own players' do);
# the stream request goes in ONE write (Lyrion reads an HTTP request blocking, 10 s, when it comes in pieces).
#   new({ mac, name, maxRate, dir, log, send(ev), stalled(), identify(fresh, cb(id|undef, start ms, ready)) })
#   ->start, ->stop, ->phoneEvent({ ev, seq, ms, playing, form }), ->item(seq, opus), ->whole(seq, opus, ms, cb(ok)) —
#   [opus] 0 the file, else the Opus bitrate (256, 128, 96: item 177) —
#   ->quiet (seconds since the phone was heard), ->nowPlaying, ->playing, ->holdsCurrent

use strict;
use Time::HiRes ();
use File::Path ();
use Plugins::MallardHelper::Slimproto;
use Plugins::MallardHelper::Opus;

my $SP = 'Plugins::MallardHelper::Slimproto';
our $STALL_S = $ENV{MALLARD_RELAY_STALL_S} || 6;   # a track's stream that brings nothing in this long: let go (Recover)
our $PORT = $ENV{MALLARD_SLIMPROTO_PORT} || 3483;

sub _now { Time::HiRes::time() * 1000 }

sub new {
	my ($class, $o) = @_;
	my $self = bless { %$o, items => {}, seq => 0, bytes => 0, reconnect => 0, stopped => 0, current => undef,
		pos => { ms => 0, at => _now(), playing => 0 }, sentSTMl => 0, t0 => _now(), lastPhone => _now() }, $class;
	File::Path::mkpath($self->{dir}) unless -d $self->{dir};
	return $self;
}

sub _note { my ($self, $m) = @_; $self->{log}->info("relay \"$self->{name}\": $m") if $self->{log} }
sub _jiffies { my $self = shift; int(_now() - $self->{t0}) % 4294967296 }
sub _elapsed { my $p = shift->{pos}; $p->{ms} + ($p->{playing} ? (_now() - $p->{at} > 0 ? _now() - $p->{at} : 0) : 0) }

sub _write {
	my ($self, $bytes) = @_;
	my $s = $self->{sock} or return;
	Slim::Networking::Select::writeNoBlock($s, \$bytes);
}

sub _stat {
	my ($self, $event, $serverTs) = @_;
	my $c = $self->{current};
	$self->_note("→ Lyrion $event" . ($c ? sprintf(' (#%d at %d ms)', $c->{seq}, $self->_elapsed) : '')) if $event ne 'STMt';
	$self->_write($SP->can('stat')->({ event => $event, jiffies => $self->_jiffies, serverTs => $serverTs || 0, bytes => $self->{bytes},
		elapsedMs => $c ? $self->_elapsed : 0, streamSize => 2 << 20, streamFull => $c && !$c->{done} ? 1 << 20 : 0,
		outSize => 1 << 20, outFull => $self->{pos}{playing} ? 1 << 19 : 0 }));
}

# The address Lyrion's players reach it on: its --playeraddr when set, else this machine.
sub _host { $main::localClientNetAddr && $main::localClientNetAddr ne '0.0.0.0' ? $main::localClientNetAddr : '127.0.0.1' }

# Connect (again) and say hello; Lyrion keeps the player's queue across a reconnect.
sub _open {
	my $self = shift;
	return if $self->{stopped};
	my $async = Slim::Networking::Async->new;
	$async->open({ Host => _host(), PeerPort => $PORT, Timeout => 5,
		onConnect => sub {
			return $async->socket->close if $self->{stopped};
			my $s = $self->{sock} = $async->socket;
			my $read = Plugins::MallardHelper::Slimproto::reader(sub { $self->_frame(@_) });
			Slim::Networking::Select::addRead($s, sub {
				my $n = sysread($s, my $buf, 65536);
				if (!defined $n) { return if $!{EWOULDBLOCK} || $!{EAGAIN} || $!{EINTR}; }
				return $self->_closed($s) unless $n;
				eval { $read->($buf); 1 } or do { $self->{log}->warn("relay \"$self->{name}\": $@") if $self->{log}; $self->_closed($s) };
			}, 1);
			$self->{log}->info("relay player \"$self->{name}\" ($self->{mac}) connected to Lyrion") if $self->{log};
			$self->_write(Plugins::MallardHelper::Slimproto::helo({ mac => $self->{mac}, reconnect => $self->{reconnect}, bytes => $self->{bytes},
				caps => Plugins::MallardHelper::Slimproto::capabilities({ maxRate => $self->{maxRate} }) }));
			$self->{reconnect} = 1;
		},
		onError => sub { $self->_retry("couldn't connect ($_[1])") } });
}

sub _closed {
	my ($self, $s) = @_;
	Slim::Networking::Select::removeRead($s);
	Slim::Networking::Select::removeWrite($s);
	close $s;
	return unless $self->{sock} && $self->{sock} == $s;
	delete $self->{sock};
	$self->_retry('Lyrion closed the connection');
}

sub _retry {
	my ($self, $why) = @_;
	return if $self->{stopped};
	$self->{log}->warn("relay player \"$self->{name}\": $why; again in 3 s") if $self->{log};
	Slim::Utils::Timers::killTimers($self, \&_open);
	Slim::Utils::Timers::setTimer($self, Time::HiRes::time() + 3, \&_open);
}

sub _frame {
	my ($self, $op, $p) = @_;
	if ($op eq 'strm') { my $s = Plugins::MallardHelper::Slimproto::parseStrm($p) or return; return $self->_strm($s) }
	return $self->_write(Plugins::MallardHelper::Slimproto::setdName($self->{name})) if $op eq 'setd' && $p eq "\0";
	# audg (Lyrion's volume: the player is fixed at 100% and its volume is the phone's own), aude, audc, serv, vers, …: nothing.
}

sub _strm {
	my ($self, $s) = @_;
	my $c = $s->{command};
	$self->_note("Lyrion strm $c" . ($c eq 's' ? " (format $s->{format}, autostart $s->{autostart})" : '')) if $c ne 't';
	if ($c eq 't') {
		return $self->_write(Plugins::MallardHelper::Slimproto::stat({ event => 'STMt', jiffies => $self->_jiffies, serverTs => $s->{replayGain},
			bytes => $self->{bytes}, elapsedMs => $self->{current} ? $self->_elapsed : 0 }));
	}
	if ($c eq 'q') { $self->_dropAll; $self->{send}->({ cmd => 'stop' }); return $self->_stat('STMf') }
	if ($c eq 'f') { $self->_stat('STMf') if $self->_dropQueued; return }
	if ($c eq 'p') {
		return unless $s->{replayGain} == 0;   # a pause for an interval: nothing to do
		$self->{pos} = { ms => $self->_elapsed, at => _now(), playing => 0 };
		$self->{send}->({ cmd => 'pause' });
		return $self->_stat('STMp');
	}
	if ($c eq 'u') {
		$self->{pos} = { ms => $self->_elapsed, at => _now(), playing => $self->{current} ? 1 : 0 };
		$self->{send}->({ cmd => 'resume' });
		return $self->_stat('STMr');
	}
	return $self->_stream($s) if $c eq 's';
}

# strm s: the next track's bytes, fetched from Lyrion as its request says, spooled, and offered to the phone.
sub _stream {
	my ($self, $s) = @_;
	$self->_stat('STMf');
	$self->{sentSTMl} = 0;
	my $n = ++$self->{seq};
	my $playing = $self->{current} && grep { $_->{started} } values %{ $self->{items} };
	my $file = "$self->{dir}/$n";
	open(my $fh, '>', $file) or do { $self->{log}->error("relay: can't write $file: $!") if $self->{log}; return };
	binmode $fh;
	my $it = $self->{items}{$n} = { seq => $n, fmt => $s->{format}, pcmSize => $s->{pcmSize}, mime => Plugins::MallardHelper::Slimproto::mimeFor($s->{format}, $s->{pcmSize}),
		file => $file, fh => $fh, size => 0, got => 0, done => 0, failed => 0, autostart => $s->{autostart}, start => $playing ? 0 : 1,
		held => 0, started => 0, waiters => [] };
	# FLAC restarted part-way arrives with no header (Slimproto.pm flacFixer): put back before it is kept
	$it->{fix} = Plugins::MallardHelper::Slimproto::flacFixer() if ($s->{format} // '') eq 'f' && ($s->{pcmSize} // '') ne 'o';
	my $ip = $s->{serverIp} ? join('.', unpack('C4', pack('N', $s->{serverIp}))) : _host();
	my $async = Slim::Networking::Async->new;
	$async->open({ Host => $ip, PeerPort => $s->{serverPort} || 9000, Timeout => 5,
		onConnect => sub {
			my $sock = $async->socket;
			return close $sock unless $self->{items}{$n};
			$it->{sock} = $sock;
			my $req = $s->{request};
			syswrite($sock, $req);   # whole, in one write (see the head)
			$self->_stat('STMc');
			my ($head, $inBody) = ('', 0);
			Slim::Networking::Select::addRead($sock, sub {
				my $got = sysread($sock, my $d, 65536);
				if (!defined $got) { return if $!{EWOULDBLOCK} || $!{EAGAIN} || $!{EINTR}; $it->{failed} = 1 }
				return $self->_ended($it) unless $got;
				if (!$inBody) {
					$head .= $d;
					my $end = index($head, "\r\n\r\n");
					return if $end < 0;
					$inBody = 1;
					$it->{answered} = 1;
					$self->_note("#$n: Lyrion answered \"" . (split /\r\n/, $head)[0] . '"');
					$self->_write(Plugins::MallardHelper::Slimproto::resp(substr($head, 0, $end + 4)));
					return $self->_fromPlugin($it) if $it->{byId};   # the phone plays it from the plugin: Lyrion's bytes aren't fetched
					$d = substr($head, $end + 4);
				}
				return unless length $d;
				Slim::Utils::Timers::killTimers($it, \&_stall);
				$self->{bytes} += length $d;
				$it->{got} += length $d;
				$d = $it->{fix}{push}->($d) if $it->{fix};
				$it->{head} = substr($d, 0, 16) if !defined $it->{head} && length $d;
				if ($it->{fh} && length $d) { print { $it->{fh} } $d; $it->{size} += length $d }
				# A paused start (autostart 0): Lyrion waits for STMl, once enough is in, before it says strm u.
				if ($it->{start} && $it->{autostart} == 0 && !$self->{sentSTMl} && $it->{got} >= ($s->{threshold} || 1) * 1024) { $self->{sentSTMl} = 1; $self->_stat('STMl') }
			}, 1);
		},
		onError => sub { $it->{failed} = 1; $self->_ended($it) } });
	# Nothing from Lyrion in STALL_S: let the stream go QUIETLY (STMn or a failing DSCO would make Lyrion skip it, STMd
	# would say it was delivered) and hand it to the recovery (Recover.pm).
	Slim::Utils::Timers::setTimer($it, Time::HiRes::time() + $STALL_S, \&_stall, $self);
	# Lyrion's ReplayGain for this track (16.16; 0 none), for the phone to apply.
	my $g = $s->{replayGain};
	$it->{gainDb} = $g > 0 && $g != 65536 ? sprintf('%.2f', 20 * log($g / 65536) / log(10)) + 0 : undef;
	# Which track it is, so the phone plays it by id (from its cache when it holds it whole); asked 1.5 s at most.
	my $told = 0;
	my $add = sub {
		return if $told++;
		Slim::Utils::Timers::killTimers($it, \&_late);
		return unless $self->{items}{$n};
		my ($id, $startMs, $ready) = @_;
		$it->{tid} = $id;   # which track it is, for its signal path on Now playing (ApiZones, item 180)
		$startMs = $id ? int($startMs || 0) : 0;
		$self->_note("→ phone: add #$n, " . ($it->{start} ? 'a fresh start' : 'next') . ', ' . ($id ? "track $id by its id" . ($startMs ? " from $startMs ms" : '') : "as the player's bytes") . " ($it->{mime})");
		# start_ms: where in the track Lyrion starts it (a seek, or its resume-by-restart); ready: the plugin holds it whole
		# now in the phone's form (a start part-way into one still being made plays the player's bytes: no length to seek in)
		$self->{send}->({ cmd => 'add', seq => 0 + $n, mime => $it->{mime}, fresh => $it->{start} ? \1 : \0,
			play => ($it->{autostart} == 1 || $it->{autostart} == 3) ? \1 : \0, gain_db => $it->{gainDb}, track_id => $id,
			start_ms => 0 + $startMs, ready => $ready ? \1 : \0 });
		# THE PLUGIN PLAYS IT, NOT LYRION (owner, 1 Dec: "LMS doesn't technically play it"): a track the phone plays by its id
		# (Mallard's RelayCommand.byId: from the start, or part-way into a whole file) needs nothing of Lyrion's stream — a
		# Qobuz or TIDAL one was fetched twice, once here for nothing. Let go as soon as Lyrion answers (or now, if it has).
		if ($id && (!$startMs || $ready)) { $it->{byId} = 1; $self->_fromPlugin($it) if $it->{answered} }
	};
	return $add->(undef) unless $self->{identify};
	Slim::Utils::Timers::setTimer($it, Time::HiRes::time() + 1.5, \&_late, $add);
	$self->{identify}->($it->{start}, $add);
}

sub _late { my ($it, $add) = @_; $add->(undef) }

# Track [it] is played from the plugin by its id: Lyrion's stream let go, and Lyrion told it was delivered as a player
# that read it all would tell it — STMl for a held start (Lyrion's strm u follows), DSCO and STMd once the phone has
# started a starting track (the trap), at once for one queued behind. Nothing spooled: the player's bytes for it are none.
sub _fromPlugin {
	my ($self, $it) = @_;
	return if $it->{delivered}++;
	Slim::Utils::Timers::killTimers($it, \&_stall);
	$self->_letGo($it);
	close(delete $it->{fh}) if $it->{fh};
	unlink $it->{file};
	$it->{done} = $it->{failed} = 1;   # no bytes of Lyrion's here: /phone/track says so at once
	_wake($it);
	return unless $self->{items}{ $it->{seq} };
	$self->_note("#$it->{seq}: the phone plays it from the plugin; Lyrion's stream let go");
	if ($it->{start} && $it->{autostart} == 0 && !$self->{sentSTMl}) { $self->{sentSTMl} = 1; $self->_stat('STMl') }
	if ($it->{start} && !$it->{started}) { $it->{held} = 1 } else { $self->_write(Plugins::MallardHelper::Slimproto::dsco(0)); $self->_stat('STMd') }
}

sub _stall {
	my ($it, $self) = @_;
	return if !$self->{items}{ $it->{seq} } || $it->{got} > 0;
	$it->{stalled} = 1;
	$it->{failed} = $it->{done} = 1;   # no audio: whoever waits for it (whole, its Opus) is told now (item 229), not at a deadline
	_wake($it);
	$self->{log}->warn("relay \"$self->{name}\": #$it->{seq}: Lyrion sent no audio in $STALL_S s") if $self->{log};
	$self->_letGo($it);
	$self->{stalled}->() if $self->{stalled};
}

sub _letGo {
	my ($self, $it) = @_;
	if (my $s = delete $it->{sock}) { Slim::Networking::Select::removeRead($s); close $s }
}

sub _wake { my $it = shift; my @w = @{ $it->{waiters} }; $it->{waiters} = []; $_->() for @w }

# The track's stream ended (Lyrion closed it, or it failed).
sub _ended {
	my ($self, $it) = @_;
	return if $it->{delivered};   # let go for the plugin (_fromPlugin): already told
	$self->_letGo($it);
	Slim::Utils::Timers::killTimers($it, \&_stall);
	return unless $self->{items}{ $it->{seq} };   # dropped (q / f)
	if ($it->{fix} && $it->{fh}) { my $rest = (delete $it->{fix})->{end}->(); if (length $rest) { print { $it->{fh} } $rest; $it->{size} += length $rest } }
	close(delete $it->{fh}) if $it->{fh};
	if ($it->{stalled} || !$it->{got}) {   # no audio at all: never "delivered"; the recovery decides
		$it->{failed} = $it->{done} = 1;
		_wake($it);
		if (!$it->{stalled}) { $it->{stalled} = 1; $self->_note("#$it->{seq}: Lyrion closed the stream with no audio"); $self->{stalled}->() if $self->{stalled} }
		return;
	}
	$it->{done} = 1;
	_wake($it);
	$self->_note("#$it->{seq}: all $it->{size} bytes from Lyrion" . ($it->{failed} ? ' (the stream failed)' : ''));
	if ($it->{start} && $it->{autostart} == 0 && !$self->{sentSTMl}) { $self->{sentSTMl} = 1; $self->_stat('STMl') }
	# The trap: a track that starts playback holds DSCO and STMd until the phone says it started.
	if ($it->{start} && !$it->{started}) { $it->{held} = 1 } else { $self->_write(Plugins::MallardHelper::Slimproto::dsco(0)); $self->_stat('STMd') }
}

# Item [n] as Opus at [kbps] (Opus.pm; 256 unless 128 or 96), made once from the whole file and kept beside it.
sub _opusOf {
	my ($self, $n, $kbps) = @_;
	my $it = $self->{items}{$n} or return undef;
	my $k = Plugins::MallardHelper::Opus::bitrate($kbps);
	return $it->{opus}{$k} if $it->{opus} && $it->{opus}{$k};
	my $a = $it->{opus}{$k} = { file => "$it->{file}." . ($k == 256 ? '' : "$k.") . 'opus', mime => 'audio/ogg', size => 0, done => 0, failed => 0, waiters => [] };
	my $go = sub {
		my $type = Plugins::MallardHelper::Slimproto::typeFor($it->{fmt}, $it->{pcmSize}, $it->{head});
		if (!$self->{items}{$n} || $it->{failed} || !$type) { $a->{failed} = $a->{done} = 1; return _wake($a) }
		Plugins::MallardHelper::Opus::make($type, $it->{file}, $a->{file}, sub {
			$a->{failed} = 1 unless $_[0];
			$a->{size} = -s $a->{file} || 0;
			$a->{done} = 1;
			_wake($a);
		}, undef, $k);
	};
	# From the whole file: an MP4 (ALAC) names its frames at its end.
	if ($it->{done}) { $go->() } else { push @{ $it->{waiters} }, $go }
	return $a;
}

sub _art { my ($self, $n, $opus) = @_; $opus ? $self->_opusOf($n, $opus) : $self->{items}{$n} }

# An item, for the route that serves it: { mime, done, size, file }; undef when there is none.
sub item {
	my ($self, $n, $opus) = @_;
	my $a = $self->_art($n, $opus) or return undef;
	return { mime => $a->{mime}, done => $a->{done}, size => $a->{size}, file => $a->{file}, failed => $a->{failed} };
}

# [cb]->(1) once item [n] (its Opus) is all here and good, ->(0) when it isn't within [secs].
sub whole {
	my ($self, $n, $opus, $secs, $cb) = @_;
	my $a = $self->_art($n, $opus);
	return $cb->($a && !$a->{failed} ? 1 : 0) if !$a || $a->{done};
	# each caller's deadline is its OWN timer (item 229): killing them by the item took every other caller's away, and one
	# whose track never came then waited for good
	my ($answered, $mine) = (0, {});
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($mine, \&_wholeLate); $cb->(@_) };
	push @{ $a->{waiters} }, sub { $once->($a->{failed} ? 0 : 1) };
	Slim::Utils::Timers::setTimer($mine, Time::HiRes::time() + $secs, \&_wholeLate, $once);
}
sub _wholeLate { $_[1]->(0) }

sub _forget {
	my ($self, $it) = @_;
	delete $self->{items}{ $it->{seq} };
	$self->_letGo($it);
	Slim::Utils::Timers::killTimers($it, \&_stall);
	Slim::Utils::Timers::killTimers($it, \&_late);
	close(delete $it->{fh}) if $it->{fh};
	$it->{done} = $it->{failed} = 1;
	_wake($it);
	unlink $it->{file};
	for my $a (values %{ $it->{opus} || {} }) { $a->{done} = $a->{failed} = 1; _wake($a); unlink $a->{file} }
}

sub _dropAll {
	my $self = shift;
	$self->_forget($_) for values %{ $self->{items} };
	$self->{current} = undef;
	$self->{pos} = { ms => 0, at => _now(), playing => 0 };
}

# strm f: the tracks not yet started let go (the playlist changed after the one streaming).
sub _dropQueued {
	my $self = shift;
	my $n = 0;
	for my $it (sort { $a->{seq} <=> $b->{seq} } values %{ $self->{items} }) {
		next if $it->{started};
		$self->_forget($it);
		$self->{send}->({ cmd => 'drop', seq => 0 + $it->{seq} });
		$n++;
	}
	return $n;
}

# The phone, about what it plays: started (an item began making sound), pos (where it is in it), drained (nothing left
# to play), failed (it couldn't play one).
sub phoneEvent {
	my ($self, $e) = @_;
	$self->{lastPhone} = _now();
	my $ev = $e->{ev} // '';
	$self->_note("phone: $ev #" . ($e->{seq} // '') . ' at ' . ($e->{ms} || 0) . ' ms') if $ev ne 'pos';
	my $it = defined $e->{seq} ? $self->{items}{ $e->{seq} } : undef;
	my $ms = ($e->{ms} || 0) > 0 ? $e->{ms} : 0;
	if ($ev eq 'started' && $it && !$it->{started}) {
		$it->{started} = 1;
		$it->{form} = ($e->{form} // '') =~ /^(opus(?:128|96)?|orig)$/ ? $1 : undef;   # what the phone plays it as (Now playing's quality)
		$self->_forget($_) for grep { $_->{seq} < $it->{seq} } values %{ $self->{items} };
		$self->{current} = $it;
		$self->{pos} = { ms => $ms, at => _now(), playing => 1 };
		$self->_stat('STMs');
		if ($it->{held}) { $it->{held} = 0; $self->_write(Plugins::MallardHelper::Slimproto::dsco(0)); $self->_stat('STMd') }
	} elsif ($ev eq 'pos' && $it && $self->{current} && $it == $self->{current}) {
		$self->{pos} = { ms => $ms, at => _now(), playing => $e->{playing} ? 1 : 0 };
	} elsif ($ev eq 'drained') {
		$self->{pos} = { ms => $self->_elapsed, at => _now(), playing => 0 };
		$self->_stat('STMu');
		$self->{current} = undef;
	} elsif ($ev eq 'failed' && $it && !$it->{stalled}) {   # a stalled track isn't the phone's failing: no STMn (Lyrion would skip)
		$self->_stat('STMn');
	}
}

# STMt once a second while the phone plays (squeezelite's heartbeat; Lyrion reads the position from it).
sub _beat {
	my $self = shift;
	return if $self->{stopped};
	$self->_stat('STMt') if $self->{pos}{playing} && $self->{current};
	Slim::Utils::Timers::setTimer($self, Time::HiRes::time() + 1, \&_beat);
}

sub start { my $self = shift; $self->_open; Slim::Utils::Timers::setTimer($self, Time::HiRes::time() + 1, \&_beat); $self }

sub stop {
	my $self = shift;
	$self->{stopped} = 1;
	Slim::Utils::Timers::killTimers($self, \&_open);
	Slim::Utils::Timers::killTimers($self, \&_beat);
	$self->_dropAll;
	if (my $s = delete $self->{sock}) { Slim::Networking::Select::removeRead($s); Slim::Networking::Select::removeWrite($s); close $s }
	File::Path::rmtree($self->{dir});
}

# Seconds since the phone was last heard from.
sub quiet { (_now() - shift->{lastPhone}) / 1000 }

sub playing { shift->{pos}{playing} ? 1 : 0 }

# The phone has the track it was playing, and Lyrion's connection is up: a strm u reaches it (item 259).
sub holdsCurrent { my $self = shift; return $self->{current} && $self->{sock} && !$self->{stopped} ? 1 : 0 }

# What the phone plays now, for Now playing's quality line: as Opus or the file ({form}), and Lyrion's gain for it.
sub nowPlaying {
	my $self = shift;
	if (my $c = $self->{current}) { return { form => $c->{form}, gainDb => $c->{gainDb}, id => $c->{tid} } }
	my ($next) = sort { $b->{seq} <=> $a->{seq} } values %{ $self->{items} };
	my ($kbps) = $next && $next->{opus} ? sort { $b <=> $a } keys %{ $next->{opus} } : ();
	return $kbps ? { form => Plugins::MallardHelper::Opus::form($kbps), gainDb => $next->{gainDb} } : undef;
}

1;
