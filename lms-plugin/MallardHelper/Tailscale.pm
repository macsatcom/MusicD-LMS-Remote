package Plugins::MallardHelper::Tailscale;

# AWAY FROM HOME FROM LYRION (bug-list item 70, Step 79; = lib/tailscale.js). Switched on, the plugin fetches its
# platform's Tailscale engine (Engine.pm, owner: "Download on switch-on") and runs it: Lyrion becomes a machine on the
# owner's tailnet by itself, no Tailscale on the host. The engine takes the tailnet's port 3390 and passes each request,
# through its own gate (musicdnet/gate.go: only the owner's own nodes, only the app's paths, stamped with this run's
# mark), to a loopback listener of the plugin's own (Listener.pm) — never to Lyrion's port, which would open all of Lyrion.
# Driven over 127.0.0.1 with a secret only the two know; it writes its control port to a file and goes once the plugin
# stops calling (-lease: Lyrion can neither read its output nor hold its stdin on every platform). Its identity lives in
# <prefs>/plugin/mallard-tailscale/state (prefs, never the cache: a cache wipe would sign it out).
# OFF until switched on (the switch is what downloads the engine), and never while a server mirrors the store: that
# server runs its own engine, and two would both serve.
#   status(), address(), ownIps(), login($cb), logout($cb), setEnabled($on, $cb), importIdentity($in, $cb), init($log, $upstream, $paths)

use strict;
use JSON::XS ();
use Time::HiRes ();
use File::Path ();
use Slim::Utils::Prefs;
use Plugins::MallardHelper::Engine;
use Plugins::MallardHelper::Store;

use constant PORT => 3390;          # the tailnet port (the server's: an address Mallard learned keeps working)
use constant POLL_S => 5;
use constant LEASE_S => 30;
use constant REBIND_S => 60;
use constant RESTART_S => 240;

my $JSON = JSON::XS->new->utf8->canonical;
my ($log, $upstream, $paths);
my ($proc, $ctl, $secret, $mark, $last, $error, $stopping, $restarts, $badSince, $rebound, $starting) = (undef, undef, '', '', undef, undef, 0, 0, undef, 0, 0);

sub _prefs { preferences('plugin.mallardhelper') }
sub _dir { (Slim::Utils::Prefs::dir() || '.') . '/plugin/mallard-tailscale' }
sub _hostname { my $h = _prefs()->get('tsHostname') // ''; $h =~ s/^\s+|\s+$//g; length $h ? $h : 'mallard-lyrion' }
sub enabled { _prefs()->get('tsEnabled') ? 1 : 0 }
# A server mirrors the store: it runs its own engine (and Mallard reaches the server, not this).
sub serverRuns { Plugins::MallardHelper::Store::mirrored() ? 1 : 0 }
sub available { Plugins::MallardHelper::Engine::pinned() && Plugins::MallardHelper::Engine::_arch() ? 1 : 0 }

sub init {
	($log, $upstream, $paths) = @_;
	Plugins::MallardHelper::Engine::init($log);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 5, sub { start() }) if enabled();
}

sub _trimDot { my $s = shift // ''; $s =~ s/\.$//; $s }

# "http://100.x.y.z:3390" once it has joined and serves, else undef (/api/status names it: how Mallard finds Lyrion away).
sub address {
	return undef unless $proc && $last && ($last->{state} // '') eq 'Running' && $last->{serving};
	my ($ip) = grep { /^\d+\.\d+\.\d+\.\d+$/ } @{ $last->{ips} || [] };
	return $ip ? "http://$ip:" . PORT : undef;
}

# The owner's own nodes, while the engine runs and says them; undef otherwise (Listener.pm then takes Tailscale's ranges).
sub ownIps {
	return undef unless $proc && $last && ($last->{state} // '') eq 'Running' && ref $last->{own_ips} eq 'ARRAY';
	return { map { lc($_) => 1 } @{ $last->{own_ips} } };
}

# This run's mark: what the engine stamps on every request it lets in (X-Mallard-Via), for Listener.pm to check.
sub mark { $proc ? $mark : undef }

# For the apps (Settings → Away from home), in the server's shape.
sub status {
	my $st = $last || {};
	my $running = $proc ? 1 : 0;
	return {
		available => available() ? \1 : \0, enabled => enabled() ? \1 : \0, running => $running ? \1 : \0,
		state => $running ? ($st->{state} || 'Starting') : ($starting ? 'Starting' : 'Stopped'),
		auth_url => $st->{auth_url} || undef, ips => ref $st->{ips} eq 'ARRAY' ? $st->{ips} : [],
		dns_name => $st->{dns_name} ? _trimDot($st->{dns_name}) : undef, serving => $st->{serving} ? \1 : \0,
		online => exists $st->{online} ? ($st->{online} ? \1 : \0) : undef, health => ref $st->{health} eq 'ARRAY' ? $st->{health} : [],
		address => address(), error => $error || $st->{error} || undef, version => $st->{version} || undef, hostname => _hostname(),
		(serverRuns() ? (server => \1) : ()),
	};
}

# The engine's control API: JSON in and out, the secret in X-Secret. [cb]->(answer) or ->(undef, why).
sub _call {
	my ($method, $pq, $body, $secs, $cb) = @_;
	return $cb->(undef, 'not running') unless $ctl;
	my $http = Slim::Networking::SimpleAsyncHTTP->new(sub {
		my $r = shift;
		my $j = eval { $JSON->decode($r->content) } || {};
		$cb->($j);
	}, sub {
		my ($r, $why) = @_;
		my $j = eval { $JSON->decode($r->response->content) } || {};
		$cb->(undef, $j->{error} || $why || 'no answer');
	}, { timeout => $secs });
	my @h = ('X-Secret' => $secret);
	if ($method eq 'POST') { $http->post("http://127.0.0.1:$ctl$pq", @h, 'Content-Type' => 'application/json', $body ? $JSON->encode($body) : '') }
	else { $http->get("http://127.0.0.1:$ctl$pq", @h) }
}

sub _hex { join '', map { sprintf '%02x', int(rand(256)) } 1 .. shift }

sub start {
	return if $proc || $starting || !enabled() || serverRuns();
	$starting = 1; $stopping = 0;
	Plugins::MallardHelper::Engine::ensure(sub {
		my ($bin, $why) = @_;
		$starting = 0;
		return $error = $why unless $bin;
		return if $proc || $stopping || !enabled();
		my $dir = _dir();
		File::Path::mkpath("$dir/state") unless -d "$dir/state";
		my $cf = "$dir/control";
		unlink $cf;
		$secret = _hex(24);
		$mark = _hex(24);
		my $p = eval {
			require Proc::Background;
			local $ENV{MUSICDNET_SECRET} = $secret;
			local $ENV{HOME} = "$dir/state";
			local $ENV{TS_AUTHKEY}; delete $ENV{TS_AUTHKEY};   # given through its API, never inherited (5.10: no "delete local")
			my @args = ($bin, '-server', '-dir', "$dir/state", '-control-file', $cf, '-lease', LEASE_S);
			$^O eq 'MSWin32' ? Proc::Background->new(join ' ', map { qq{"$_"} } @args) : Proc::Background->new(@args);
		};
		return $error = "the engine didn't start: " . ($@ || 'no process') unless $p;
		$proc = $p;
		$error = undef;
		_await($p, $cf, 40);
	});
}

# The control port, once the engine has written it (10 s at most); then join.
sub _await {
	my ($p, $cf, $left) = @_;
	return unless $proc && $proc == $p;
	unless ($p->alive) { return _exited($p) }
	if (-s $cf && open(my $fh, '<', $cf)) {
		my $port = <$fh>; close $fh;
		if (defined $port && $port =~ /^(\d+)/) {
			$ctl = $1;
			return _call('POST', '/start', { Hostname => _hostname(), AuthKey => '', ControlURL => ($ENV{MALLARD_TS_CONTROL_URL} || '') }, 30, sub {
				my (undef, $why) = @_;
				if ($why) { $error = $why; $log->warn("Tailscale: couldn't start: $why") if $log }
				else { $log->info('Tailscale started as "' . _hostname() . '"') if $log }
				_poll();
			});
		}
	}
	return _giveUp($p, "the engine didn't start") if $left <= 0;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.25, sub { _await($p, $cf, $left - 1) });
}

sub _giveUp { my ($p, $why) = @_; $error = $why; $log->warn("Tailscale: $why") if $log; _kill(); }

# Every few seconds (which also holds the engine's lease): how it is, and once joined, serving through the gate.
# ONE CHAIN (item 230): an answer for an engine that has since been replaced goes no further, and only one look waits.
sub _poll {
	return unless $proc && !$stopping;
	return _exited($proc) unless $proc->alive;
	my $p = $proc;
	_call('GET', '/status', undef, 4, sub {
		my ($st) = @_;
		return unless $proc && $proc == $p;   # the engine was started again meanwhile: its own chain looks
		if ($st && ref $st eq 'HASH') {
			my $was = $last ? $last->{state} : '';
			$last = $st;
			if (($st->{state} // '') eq 'Running' && !$st->{serving} && $upstream && $upstream->()) {
				my $q = sprintf('/serve?port=%d&upstream=%s&own=1&paths=%s&mark=%s', PORT, _esc('http://127.0.0.1:' . $upstream->()), _esc(join(',', @{ $paths || [] })), $mark);
				return _call('POST', $q, undef, 10, sub {
					my (undef, $why) = @_;
					$log->warn("Tailscale: couldn't serve: $why") if $why && $log;
					$restarts = 0 unless $why;
					_again();
				});
			}
			$log->info('Tailscale: waiting to be signed in (Settings → Away from home)') if $log && ($st->{state} // '') eq 'NeedsLogin' && ($was // '') ne 'NeedsLogin';
			return if _watch($st);
		}
		_again();
	});
}

sub _again {
	Slim::Utils::Timers::killTimers(undef, \&_poll);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + POLL_S, \&_poll) if $proc && !$stopping;
}

sub _esc { my $s = shift; $s =~ s/([^A-Za-z0-9_.~-])/sprintf('%%%02X', ord $1)/ge; $s }

# The watchdog: running but not online, or Tailscale warning, for a minute → rebind; still so 4 minutes later → restart.
sub _watch {
	my $st = shift;
	my @health = ref $st->{health} eq 'ARRAY' ? @{ $st->{health} } : ();
	my $bad = ($st->{state} // '') eq 'Running' && ((exists $st->{online} && !$st->{online}) || @health);
	unless ($bad) { $badSince = undef; $rebound = 0; return 0 }
	my $now = time();
	unless (defined $badSince) { $badSince = $now; return 0 }
	if ($rebound && $now - $rebound >= RESTART_S) {
		$log->warn('Tailscale: still not well after a rebind; starting the engine afresh') if $log;
		($badSince, $rebound) = (undef, 0);
		restart();
		return 1;
	}
	if (!$rebound && $now - $badSince >= REBIND_S) {
		$rebound = $now;
		$log->warn('Tailscale: not well for a minute; asking it to rebind') if $log;
		_call('POST', '/rebind', undef, 12, sub { $log->warn("Tailscale rebind: $_[1]") if $_[1] && $log });
	}
	return 0;
}

# The engine went by itself: started again, more slowly each time.
sub _exited {
	my $p = shift;
	return unless $proc && $proc == $p;
	($proc, $ctl, $last) = (undef, undef, undef);
	return if $stopping;
	$error = 'the engine stopped (' . ($p->exit_code // '?') . ')';
	$log->warn("Tailscale: $error") if $log;
	my $wait = 2 * (1 << ($restarts < 5 ? $restarts : 5)); $wait = 60 if $wait > 60;
	$restarts++;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + $wait, sub { start() });
}

sub _kill { my $p = $proc; ($proc, $ctl, $last) = (undef, undef, undef); $p->die if $p && $p->alive }

sub stop { $stopping = 1; _kill() }

sub restart { stop(); Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.3, sub { start() }) }

# The routes' halves: [cb]->(code, answer).
sub login {
	my $cb = shift;
	return $cb->(409, { error => 'Lyrion\'s server runs Tailscale: sign in from it' }) if serverRuns();
	return $cb->(409, { error => 'Away from home is switched off' }) unless enabled();
	unless ($proc && $ctl) { start(); return $cb->(200, status()) }   # the engine starting: its link comes with the next status
	_call('POST', '/login', undef, 20, sub {
		my ($st, $why) = @_;
		return $cb->(500, { error => $why }) unless $st;
		$last = { %{ $last || {} }, %$st };
		$cb->(200, status());
	});
}

sub logout {
	my $cb = shift;
	return $cb->(200, status()) unless $proc && $ctl;
	_call('POST', '/logout', undef, 15, sub {
		my (undef, $why) = @_;
		return $cb->(500, { error => $why }) if $why;
		restart();   # started afresh, it asks to be signed in again
		$cb->(200, status());
	});
}

# THE MOVE (Step 80, owner: "move over their Tailscale and existing data"): the server's node — its state folder's files,
# {name => base64} — taken in as this plugin's own, so Lyrion is the SAME machine on the tailnet (the same address:
# Mallard's away path goes on working). Only into a plugin that has no node of its own yet (never over one in use), and
# only once the server has stopped mirroring the store (it stopped its own engine first: one node, one engine).
sub importIdentity {
	my ($in, $cb) = @_;
	return $cb->(409, { error => 'the server still runs: it stops its own Tailscale and the store first' }) if serverRuns();
	return $cb->(409, { error => 'Away from home is running here already' }) if $proc || $starting;
	my $files = ref $in eq 'HASH' && ref $in->{files} eq 'HASH' ? $in->{files} : undef;
	return $cb->(400, { error => 'files required' }) unless $files && %$files;
	my $state = _dir() . '/state';
	if (opendir(my $dh, $state)) {
		my @had = grep { !/^\.\.?$/ } readdir $dh; closedir $dh;
		return $cb->(409, { error => 'this Lyrion is on a tailnet of its own already' }) if @had;
	}
	require MIME::Base64;
	my %out;
	for my $name (sort keys %$files) {
		return $cb->(400, { error => "not a file name: $name" }) unless $name =~ m{^[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*$} && $name !~ m{(?:^|/)\.\.?(?:/|$)};
		my $b = MIME::Base64::decode_base64($files->{$name} // '');
		$out{$name} = $b;
	}
	File::Path::mkpath($state) unless -d $state;
	for my $name (sort keys %out) {
		my $path = "$state/$name";
		(my $d = $path) =~ s{/[^/]+$}{};
		File::Path::mkpath($d) unless -d $d;
		open(my $fh, '>', $path) or return $cb->(500, { error => "couldn't write $name: $!" });
		binmode $fh; print {$fh} $out{$name}; close $fh;
		chmod 0600, $path;
	}
	my $host = $in->{hostname} // ''; $host =~ s/^\s+|\s+$//g;
	_prefs()->set('tsHostname', $host) if $host =~ /^[A-Za-z0-9][A-Za-z0-9-]{0,62}$/;
	_prefs()->set('tsEnabled', 1);
	$log->info('Tailscale: the server\'s node taken in (' . (0 + keys %out) . ' files); starting as it') if $log;
	$error = undef;
	start();
	$cb->(200, status());
}

sub setEnabled {
	my ($on, $cb) = @_;
	_prefs()->set('tsEnabled', $on ? 1 : 0);
	if ($on) { $error = undef; start() } else { stop() }
	$cb->(200, status());
}

1;
