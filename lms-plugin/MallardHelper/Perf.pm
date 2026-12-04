package Plugins::MallardHelper::Perf;

# WHAT LYRION AND ITS MACHINE WERE DOING (bug-list item 170): read for the diagnostic log (ApiDiagnostics.pm) so a
# report of "Lyrion is slow since Mallard" can be told apart from a scan, another plugin or a busy machine.
#   snapshot()  every five minutes while diagnostic logging is on: Lyrion's memory and CPU since the last one, how late
#               Lyrion's own timers fired (it is ONE thread: everything waits while anything holds it), what it is running
#               (opusenc, sox, the Tailscale engine…), the machine's load, memory and cores, the library and a scan
#   header()    in a downloaded log: the machine, and every plugin Lyrion has loaded that isn't its own, with its version
#   job()       one line for each of Mallard's heavy jobs as it ends, with how long it took
# Linux reads /proc; macOS asks ps for memory; elsewhere a reading it can't make is said to be unknown, never guessed.
# It only READS: nothing here changes Lyrion, and the sampler is a one-second timer that does nothing while logging is off.

use strict;
use Time::HiRes ();
use POSIX ();

our $PROC = '/proc';   # the tests point it at a made-up one
our $OS = $^O;
use constant SAMPLE => 1;      # how often the timer lateness is measured, in seconds
use constant IDLE => 5;        # the timer's turn while logging is off (nothing is recorded)
use constant STALL => 0.25;    # a timer this late (s) is counted as a stall: every screen and player waited that long

my %lag;      # the window since the last snapshot: n, sum, max, maxAt, stalls
my %last;     # the last snapshot's wall time and CPU seconds
_resetLag();

sub _resetLag { %lag = (n => 0, sum => 0, max => 0, maxAt => 0, stalls => 0) }

sub _read {
	my $f = shift;
	open(my $fh, '<', $f) or return undef;
	local $/;
	my $s = <$fh>;
	close $fh;
	$s;
}

sub _on { Plugins::MallardHelper::ApiDiagnostics->can('on') ? (eval { Plugins::MallardHelper::ApiDiagnostics::on() } ? 1 : 0) : 0 }

# The timer lateness sampler: started once (ApiDiagnostics::init).
sub start {
	my $due = Time::HiRes::time() + SAMPLE;
	my $tick; $tick = sub {
		my $now = Time::HiRes::time();
		lateBy($now - $due, $now) if _on();
		$due = $now + (_on() ? SAMPLE : IDLE);
		Slim::Utils::Timers::setTimer(undef, $due, $tick);
	};
	Slim::Utils::Timers::setTimer(undef, $due, $tick);
}

# One reading: a timer fired [late] seconds after it was due, at [now].
sub lateBy {
	my ($late, $now) = @_;
	$late = 0 if $late < 0;
	$lag{n}++;
	$lag{sum} += $late;
	if ($late > $lag{max}) { $lag{max} = $late; $lag{maxAt} = $now }
	$lag{stalls}++ if $late >= STALL;
}

sub _ms { my $s = shift; int($s * 1000 + 0.5) }
sub _mb { my $kb = shift; defined $kb ? sprintf('%.0f MB', $kb / 1024) : 'unknown' }
sub _clock { POSIX::strftime('%H:%M:%S', localtime shift) }

# What the window says, and a new window started.
sub lagLine {
	my $l = { %lag };
	_resetLag();
	return 'not measured yet' unless $l->{n};
	'late by ' . _ms($l->{sum} / $l->{n}) . ' ms on average, ' . _ms($l->{max}) . ' ms at worst'
		. ($l->{max} > 0 ? ' (at ' . _clock($l->{maxAt}) . ')' : '') . ", $l->{stalls} stall" . ($l->{stalls} == 1 ? '' : 's')
		. ' of ' . _ms(STALL) . " ms or more in $l->{n} readings";
}

# A process's memory in KB: { rss, peak, size }, or undef where it can't be read.
sub memory {
	my $pid = shift // $$;
	my $s = _read("$PROC/$pid/status");
	if (defined $s) {
		my %m;
		for my $k (qw(VmRSS VmHWM VmSize)) { $m{$k} = $1 if $s =~ /^$k:\s*([0-9]+)\s*kB/m }
		return defined $m{VmRSS} ? { rss => 0 + $m{VmRSS}, peak => 0 + ($m{VmHWM} // 0), size => 0 + ($m{VmSize} // 0) } : undef;
	}
	if ($OS eq 'darwin') {
		my $out = `ps -o rss= -o vsz= -p $pid 2>/dev/null`;
		return { rss => 0 + $1, peak => 0, size => 0 + $2 } if defined $out && $out =~ /([0-9]+)\s+([0-9]+)/;
	}
	undef;
}

# Lyrion's CPU since the last call: (its own %, its finished children's %, seconds measured over), or () the first time.
sub cpu {
	my ($u, $s, $cu, $cs) = times;
	my $now = Time::HiRes::time();
	my %was = %last;
	%last = (at => $now, own => $u + $s, kids => $cu + $cs);
	return () unless $was{at} && $now > $was{at};
	my $span = $now - $was{at};
	(100 * ($last{own} - $was{own}) / $span, 100 * ($last{kids} - $was{kids}) / $span, $span);
}

# The processes Lyrion runs now (opusenc, sox, flac, the Tailscale engine…): [{ pid, name, rss }], or undef unread.
sub children {
	my $parent = shift // $$;
	opendir(my $dh, $PROC) or return undef;
	my @kids;
	for my $pid (grep { /^[0-9]+$/ } readdir $dh) {
		my $st = _read("$PROC/$pid/stat") or next;
		next unless $st =~ /^[0-9]+ \((.*)\) \S+ ([0-9]+)/s && $2 == $parent;
		my $m = memory($pid);
		push @kids, { pid => 0 + $pid, name => $1, rss => $m ? $m->{rss} : undef };
	}
	closedir $dh;
	[ sort { $a->{pid} <=> $b->{pid} } @kids ];
}

sub childrenLine {
	my $k = shift;
	return 'unknown on this system' unless $k;
	return 'none' unless @$k;
	my (%n, %kb, @order);
	for (@$k) { push @order, $_->{name} unless $n{ $_->{name} }++; $kb{ $_->{name} } += $_->{rss} // 0 }
	join(', ', map { $_ . ($n{$_} > 1 ? " ×$n{$_}" : '') . ' (' . _mb($kb{$_}) . ')' } @order);
}

# The machine: { cores, total, available (KB), load => [1, 5, 15], up (s) }; a reading it can't make is left out.
sub machine {
	my %m;
	if (defined(my $c = _read("$PROC/cpuinfo"))) { my $n = () = $c =~ /^processor\s*:/mg; $m{cores} = $n if $n }
	if (defined(my $i = _read("$PROC/meminfo"))) {
		$m{total} = 0 + $1 if $i =~ /^MemTotal:\s*([0-9]+)/m;
		$m{available} = 0 + $1 if $i =~ /^MemAvailable:\s*([0-9]+)/m;
	}
	if (defined(my $l = _read("$PROC/loadavg"))) { $m{load} = [ split /\s+/, $1 ] if $l =~ /^([0-9.]+\s+[0-9.]+\s+[0-9.]+)/ }
	if (defined(my $u = _read("$PROC/uptime"))) { $m{up} = 0 + $1 if $u =~ /^([0-9.]+)/ }
	\%m;
}

sub _span {
	my $s = int(shift // 0);
	my ($d, $h, $mi) = (int($s / 86400), int($s % 86400 / 3600), int($s % 3600 / 60));
	$d ? "${d}d ${h}h" : $h ? "${h}h ${mi}m" : "${mi}m";
}

sub machineLine {
	my $m = shift // machine();
	my @p;
	push @p, "$m->{cores} cores" if $m->{cores};
	push @p, 'memory ' . _mb($m->{available}) . ' free of ' . _mb($m->{total}) if $m->{total};
	push @p, 'load ' . join(' ', @{ $m->{load} }) if $m->{load};
	push @p, 'up ' . _span($m->{up}) if defined $m->{up};
	@p ? join(', ', @p) : 'unknown on this system';
}

# The snapshot's lines (ApiDiagnostics::snapshot writes them).
sub snapshot {
	my @out;
	my $mem = memory();
	my ($own, $kids, $span) = cpu();
	push @out, 'Lyrion: memory ' . ($mem ? _mb($mem->{rss}) . ($mem->{peak} ? ' (peak ' . _mb($mem->{peak}) . ')' : '') : 'unknown')
		. ', CPU ' . (defined $own ? sprintf('%.1f%%', $own) . ' (its programs ' . sprintf('%.1f%%', $kids) . ') over ' . _span($span) : 'from the next snapshot')
		. ', running ' . _span(time() - $^T);
	push @out, 'Lyrion timers: ' . lagLine();
	push @out, 'Lyrion runs: ' . childrenLine(children());
	push @out, 'Machine: ' . machineLine();
	push @out, 'Library: ' . library();
	@out;
}

sub library {
	my $ix = eval { Plugins::MallardHelper::Index::current() };
	my @p;
	push @p, ($ix ? (0 + @{ $ix->{records} || [] }) . ' albums' : 'no index yet');
	push @p, 'Mallard rebuilding it' if eval { Plugins::MallardHelper::Index::building() };
	push @p, 'Lyrion scanning' if eval { Slim::Music::Import->stillScanning };
	my $opus = eval { Plugins::MallardHelper::Opus::busy() };
	push @p, "$opus Opus being made" if $opus;
	join(', ', @p);
}

# Every plugin Lyrion has loaded that isn't its own ("Name version"), sorted; undef when Lyrion can't say.
sub plugins {
	my $mods = shift // eval { [ Slim::Utils::PluginManager->enabledPlugins ] };
	return undef unless ref $mods eq 'ARRAY';
	my @out;
	for my $m (grep { /^Plugins::/ } @$mods) {
		my $d = eval { Slim::Utils::PluginManager->dataForPlugin($m) } || {};
		(my $name = $m) =~ s/^Plugins:://;
		$name =~ s/::Plugin$//;
		push @out, $name . (defined $d->{version} && length $d->{version} ? " $d->{version}" : '');
	}
	[ sort { lc $a cmp lc $b } @out ];
}

# The downloaded log's header lines.
sub header {
	my $p = plugins();
	('Machine: ' . machineLine(), 'Other plugins: ' . (!$p ? 'unknown' : @$p ? join(', ', @$p) : 'none'));
}

# One of Mallard's heavy jobs ended: [name], [seconds] it took, [detail]. Written only while logging is on.
sub job {
	my ($name, $secs, $detail) = @_;
	return unless _on();
	Plugins::MallardHelper::ApiDiagnostics::line('info', 'perf', "$name took " . ($secs >= 10 ? sprintf('%.0f s', $secs) : sprintf('%.1f s', $secs))
		. (defined $detail && length $detail ? " ($detail)" : ''));
}

1;
