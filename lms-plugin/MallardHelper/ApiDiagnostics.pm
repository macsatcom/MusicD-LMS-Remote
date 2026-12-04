package Plugins::MallardHelper::ApiDiagnostics;

# THE DIAGNOSTIC LOG, SERVED BY LYRION (bug-list item 70, Step 5) — lib/diagnostics.js's routes:
#   GET|POST /mallard/api/diagnostics        { enabled } (the feature "diagnostics", off by default)
#   POST     /mallard/api/diagnostics/app    { device, text } Mallard's lines (only while on; 512 KB a request)
#   POST     /mallard/api/diagnostics/page   { lines: [{ level, text }] } the web page's errors (only while on; 600 a minute)
#   GET      /mallard/api/diagnostics/log    text/plain, as a file to save: a header (versions, Lyrion, the players), the
#            plugin's LIVE log (8 MB at most), then the newest of Lyrion's server.log and scanner.log; ?file=N one archive
#            alone (1-10) — every line through Scrub.pm, a few thousand at a time so Lyrion answers meanwhile (item 111)
#   GET      /mallard/api/diagnostics/files  { files: [{ file, name, size, modified }] } the live file (0) and the archives
# While on, the plugin keeps ITS OWN log (<prefs>/plugin/mallard-diagnostics.log: the live file and ten archives, 8 MB each): the apps' lines,
# each API request with its time, a [snapshot] every five minutes with Lyrion's memory, CPU and timer lateness, the
# machine's load and what Lyrion runs, and each of Mallard's heavy jobs with how long it took (Perf.pm, item 170). LYRION'S OWN LOG LEVELS ARE NEVER CHANGED: they are
# the owner's settings, and Lyrion writes them back to its log.conf.

use strict;
use utf8;
use File::Spec::Functions qw(catdir catfile);
use Time::HiRes ();
use POSIX ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Scrub;
use Plugins::MallardHelper::Perf;

use constant APP_MAX => 512 * 1024;
use constant SERVER_MAX => 1024 * 1024;    # Lyrion's server.log in a download: its newest 1 MB
use constant SCANNER_MAX => 256 * 1024;    # its scanner.log: the newest 256 KB
use constant SLICE => 2000;                # lines scrubbed between two turns of Lyrion's loop
use constant FILE_MAX => 8 * 1024 * 1024;
use constant ARCHIVES => 10;   # owner, 1 Dec: a live file and ten archives, 8 MB each
use constant SNAPSHOT => 5 * 60;

my ($pageWindow, $pageCount) = (0, 0);

sub routes { ('diagnostics' => \&_get, 'diagnostics/log' => \&_log, 'diagnostics/files' => \&_files) }
sub posts { ('diagnostics' => \&_set, 'diagnostics/app' => \&_app, 'diagnostics/page' => \&_page) }

sub init { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + SNAPSHOT, \&_tick); Plugins::MallardHelper::Perf::start() }
sub _tick { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + SNAPSHOT, \&_tick); snapshot() if on() }

sub on { my ($s) = Plugins::MallardHelper::Store::view('settings'); Plugins::MallardHelper::Settings::enabled($s, 'diagnostics') }
sub file { catfile(Slim::Utils::Prefs::dir(), 'plugin', 'mallard-diagnostics.log') }

# A line in the plugin's own log, as lib/log.js writes one: "YYYY-MM-DD HH:MM:SS.mmm LEVEL [tag] text".
sub line {
	my ($level, $tag, $text) = @_;
	$text = Plugins::MallardHelper::Scrub::scrub($text);   # written without what is the owner's alone (item 111)
	my $t = Time::HiRes::time();
	my $out = POSIX::strftime('%Y-%m-%d %H:%M:%S', localtime $t) . sprintf('.%03d ', int(($t - int $t) * 1000)) . sprintf('%-5s', uc $level) . " [$tag] $text\n";
	utf8::encode($out);
	my $f = file();
	mkdir catdir(Slim::Utils::Prefs::dir(), 'plugin');
	rotate($f) if -s $f && -s _ >= FILE_MAX;
	if (open(my $fh, '>>:raw', $f)) { print $fh $out; close $fh }
}

# The live file full: it becomes archive 1, each archive moves up one, and the tenth is let go (as lib/log.js's).
sub rotate {
	my $f = shift;
	unlink "$f." . ARCHIVES;
	for (my $i = ARCHIVES - 1; $i >= 1; $i--) { rename "$f.$i", "$f." . ($i + 1) if -e "$f.$i" }
	rename $f, "$f.1";
}

# Each API request while on: what was asked, what it answered, how long it took (Api.pm).
sub request { my ($method, $path, $code, $ms) = @_; line('debug', 'api', "$method /mallard/api/$path $code " . int($ms) . ' ms') }

sub snapshot {
	my @players = map { $_->name . ' (' . ($_->model || '?') . ($_->connected ? '' : ', offline') . ')' } grep { $_ } Slim::Player::Client::clients();
	line('info', 'diagnostics', '[snapshot] Mallard helper v' . Plugins::MallardHelper::Plugin::VERSION() . ', Lyrion ' . ($::VERSION // '?')
		. '; players: ' . (@players ? join(', ', @players) : 'none'));
	line('info', 'diagnostics', "[snapshot] $_") for Plugins::MallardHelper::Perf::snapshot();
}

sub _get { $_[1]->(200, { enabled => (on() ? \1 : \0) }) }

sub _set {
	my ($q, $done) = @_;
	my $want = Plugins::MallardHelper::JS::truthy($q->{enabled}) ? 1 : 0;
	Plugins::MallardHelper::ApiSettings::_save({ diagnostics => ($want ? \1 : \0) }, $done) or return;
	line('info', 'diagnostics', 'diagnostic logging switched ' . ($want ? 'on' : 'off'));
	snapshot() if $want;
	$done->(200, { enabled => (on() ? \1 : \0) });
}

my $WORD = '[A-Za-z0-9_]';
sub _levelOf { my $head = substr(shift, 0, 40); $head =~ /(?<!$WORD)(?:ERROR|FATAL)(?!$WORD)/ ? 'error' : $head =~ /(?<!$WORD)WARN(?!$WORD)/ ? 'warn' : 'info' }

sub _app {
	my ($q, $done) = @_;
	return $done->(200, { ok => \0, off => \1 }) unless on();
	my $text = Plugins::MallardHelper::JS::truthy($q->{text}) ? Plugins::MallardHelper::JS::str($q->{text}) : '';
	return $done->(413, { error => 'too much at once' }) if length($text) > APP_MAX;
	my $device = Plugins::MallardHelper::JS::truthy($q->{device}) ? Plugins::MallardHelper::JS::str($q->{device}) : 'phone';
	$device =~ s/[^A-Za-z0-9_ .'-]//g;
	for my $raw (split /\n/, $text) {
		next unless $raw =~ /\S/;
		my $l = Plugins::MallardHelper::Scrub::scrub($raw);
		line(_levelOf($l), 'app ' . substr($device, 0, 40), $l);
	}
	$done->(200, { ok => \1 });
}

sub _page {
	my ($q, $done) = @_;
	return $done->(200, { ok => \0, off => \1 }) unless on();
	my $t = time();
	($pageWindow, $pageCount) = ($t, 0) if $t - $pageWindow > 60;
	my @lines = ref $q->{lines} eq 'ARRAY' ? @{ $q->{lines} } : ();
	splice @lines, 20 if @lines > 20;
	my $req = $Plugins::MallardHelper::Api::REQUEST;
	my $ua = $req ? ($req->header('User-Agent') // '') : '';
	my $browser = $ua =~ /iPhone|iPad/ ? 'iOS' : $ua =~ /Android/ ? 'Android' : $ua =~ /Mac OS/ ? 'Mac' : $ua =~ /Windows/ ? 'Windows' : 'browser';
	for my $l (@lines) {
		last if ++$pageCount > 600;
		my $raw = ref $l eq 'HASH' && Plugins::MallardHelper::JS::truthy($l->{text}) ? Plugins::MallardHelper::JS::str($l->{text}) : '';
		my $text = Plugins::MallardHelper::Scrub::scrub(substr($raw, 0, 2000));
		next unless length $text;
		line((ref $l eq 'HASH' && ($l->{level} // '') eq 'warn') ? 'warn' : 'error', "web $browser", $text);
	}
	$done->(200, { ok => \1 });
}

# The newest [max] bytes of file [f] from a whole line, as text; undef when it can't be read.
sub _tail {
	my ($f, $max) = @_;
	open(my $fh, '<:raw', $f) or return undef;
	my $size = -s $fh;
	my $cut = $size > $max;
	seek($fh, $size - $max, 0) if $cut;
	local $/;
	my $text = <$fh> // '';
	close $fh;
	$text =~ s/^[^\n]*\n// if $cut;
	utf8::decode($text);
	return $text;
}

# The log files: the live one (0) and each archive there is (1-10), newest first.
sub _files {
	my ($q, $done) = @_;
	my $f = file();
	my @out;
	for my $n (0 .. ARCHIVES) {
		my $name = $n ? "$f.$n" : $f;
		next unless -f $name;
		push @out, { file => 0 + $n, name => (split m{[/\\]}, $name)[-1], size => 0 + (-s _), modified => 0 + int((stat _)[9] * 1000) };
	}
	$done->(200, { files => \@out });
}

# The download: the live log (?file=0, the default) with the newest of Lyrion's own logs, or one archive alone (?file=N).
sub _log {
	my ($q, $done) = @_;
	my $raw = ref $q->{file} eq 'ARRAY' ? $q->{file}[0] : $q->{file};
	my $n = defined $raw && length $raw ? Plugins::MallardHelper::JS::num($raw) : 0;
	return $done->(400, { error => 'no such log' }) unless defined $n && $n == int($n) && $n >= 0 && $n <= ARCHIVES;
	my $f = file();
	my $name = $n ? "$f.$n" : $f;
	return $done->(404, { error => 'no such log' }) if $n && !-f $name;
	my $t = time();
	my @players = map { $_->name . ' [' . $_->id . '] ' . ($_->model || '') . ($_->connected ? '' : ' (offline)') } grep { $_ } Slim::Player::Client::clients();
	my @out = ('Mallard — diagnostic log', 'Saved ' . POSIX::strftime('%Y-%m-%dT%H:%M:%SZ', gmtime $t),
		'Mallard helper v' . Plugins::MallardHelper::Plugin::VERSION() . ", Lyrion $::VERSION, Perl " . sprintf('%vd', $^V) . ", $^O",
		'Diagnostic logging: ' . (on() ? 'on' : 'off (switch it on in Settings → System for a fuller log)'),
		'Players: ' . (@players ? join('; ', @players) : 'none'),
		Plugins::MallardHelper::Perf::header(),
		'Lines are without what is yours alone: keys, passwords, emails, internet and Tailscale addresses. Read it before you send it.', '');
	my $text = _tail($name, FILE_MAX);
	my $label = (split m{[/\\]}, $name)[-1];
	push @out, defined $text ? "===== Mallard helper: $label =====\n$text" : "===== Mallard helper =====\n(no lines yet: diagnostic logging writes them while it is on)";
	unless ($n) {
		for my $which (['server', SERVER_MAX, eval { Slim::Utils::Log::serverLogFile() }], ['scanner', SCANNER_MAX, eval { Slim::Utils::Log::scannerLogFile() }]) {
			my $l = defined $which->[2] ? _tail($which->[2], $which->[1]) : undef;
			push @out, "===== Lyrion: $which->[0].log =====\n" . ($l // "(Lyrion's $which->[0].log couldn't be read)");
		}
	}
	my @lines = split /\n/, join("\n", @out), -1;
	my ($i, @clean) = (0);
	my $step;
	$step = sub {
		my $end = $i + SLICE > @lines ? 0 + @lines : $i + SLICE;
		push @clean, Plugins::MallardHelper::Scrub::scrub($lines[$_]) for $i .. $end - 1;
		$i = $end;
		return Slim::Utils::Timers::setTimer(undef, Time::HiRes::time(), $step) if $i < @lines;   # Lyrion's other work in between
		undef $step;
		my $body = join("\n", @clean) . "\n";
		line('info', 'diagnostics', 'diagnostic log downloaded (' . int(length($body) / 1024 + 0.5) . ' KB)') if on();
		utf8::encode($body);
		my $file = 'mallard-log-' . POSIX::strftime('%Y%m%d%H%M', gmtime $t) . ($n ? "-$n" : '') . '.txt';
		$done->(200, \$body, { 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Disposition' => qq{attachment; filename="$file"}, 'Cache-Control' => 'no-store, no-transform' });
	};
	$step->();
}

1;
