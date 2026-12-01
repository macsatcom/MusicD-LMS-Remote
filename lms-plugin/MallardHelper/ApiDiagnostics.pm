package Plugins::MallardHelper::ApiDiagnostics;

# THE DIAGNOSTIC LOG, SERVED BY LYRION (bug-list item 70, Step 5) — lib/diagnostics.js's routes:
#   GET|POST /mallard/api/diagnostics        { enabled } (the feature "diagnostics", off by default)
#   POST     /mallard/api/diagnostics/app    { device, text } Mallard's lines (only while on; 512 KB a request)
#   POST     /mallard/api/diagnostics/page   { lines: [{ level, text }] } the web page's errors (only while on; 600 a minute)
#   GET      /mallard/api/diagnostics/log    text/plain, as a file to save: a header (versions, Lyrion, the players), the
#            plugin's own log, then Lyrion's server.log and scanner.log read from its log folder — every line through Scrub.pm
# While on, the plugin keeps ITS OWN log (<prefs>/plugin/mallard-diagnostics.log: the live file and ten archives, 8 MB each): the apps' lines,
# each API request with its time, and a [snapshot] every five minutes. LYRION'S OWN LOG LEVELS ARE NEVER CHANGED: they are
# the owner's settings, and Lyrion writes them back to its log.conf.

use strict;
use utf8;
use File::Spec::Functions qw(catdir catfile);
use Time::HiRes ();
use POSIX ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Scrub;

use constant APP_MAX => 512 * 1024;
use constant OWN_MAX => 24 * 1024 * 1024;
use constant LYRION_MAX => 6 * 1024 * 1024;
use constant FILE_MAX => 8 * 1024 * 1024;
use constant ARCHIVES => 10;   # owner, 1 Dec: a live file and ten archives, 8 MB each
use constant SNAPSHOT => 5 * 60;

my ($pageWindow, $pageCount) = (0, 0);

sub routes { ('diagnostics' => \&_get, 'diagnostics/log' => \&_log) }
sub posts { ('diagnostics' => \&_set, 'diagnostics/app' => \&_app, 'diagnostics/page' => \&_page) }

sub init { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + SNAPSHOT, \&_tick) }
sub _tick { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + SNAPSHOT, \&_tick); snapshot() if on() }

sub on { my ($s) = Plugins::MallardHelper::Store::view('settings'); Plugins::MallardHelper::Settings::enabled($s, 'diagnostics') }
sub file { catfile(Slim::Utils::Prefs::dir(), 'plugin', 'mallard-diagnostics.log') }

# A line in the plugin's own log, as lib/log.js writes one: "YYYY-MM-DD HH:MM:SS.mmm LEVEL [tag] text".
sub line {
	my ($level, $tag, $text) = @_;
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

sub _log {
	my ($q, $done) = @_;
	my $t = time();
	my @players = map { $_->name . ' [' . $_->id . '] ' . ($_->model || '') . ($_->connected ? '' : ' (offline)') } grep { $_ } Slim::Player::Client::clients();
	my @out = ('Mallard — diagnostic log', 'Saved ' . POSIX::strftime('%Y-%m-%dT%H:%M:%SZ', gmtime $t),
		'Mallard helper v' . Plugins::MallardHelper::Plugin::VERSION() . ", Lyrion $::VERSION, Perl " . sprintf('%vd', $^V) . ", $^O",
		'Diagnostic logging: ' . (on() ? 'on' : 'off (switch it on in Settings → System for a fuller log)'),
		'Players: ' . (@players ? join('; ', @players) : 'none'),
		'Lines are without what is yours alone: keys, passwords, emails, internet and Tailscale addresses. Read it before you send it.', '');
	my ($f, $budget, @parts) = (file(), OWN_MAX);
	for my $name ("$f", map { "$f.$_" } 1 .. ARCHIVES) {   # the newest first, as far as the download's room goes
		last if $budget <= 0;
		my $text = _tail($name, $budget);
		next unless defined $text;
		$budget -= length $text;
		push @parts, '===== Mallard helper: ' . (split m{[/\\]}, $name)[-1] . " =====\n" . $text;
	}
	push @out, @parts ? @parts : ("===== Mallard helper =====\n(no lines yet: diagnostic logging writes them while it is on)");
	for my $which (['server', eval { Slim::Utils::Log::serverLogFile() }], ['scanner', eval { Slim::Utils::Log::scannerLogFile() }]) {
		my $text = defined $which->[1] ? _tail($which->[1], LYRION_MAX) : undef;
		push @out, "===== Lyrion: $which->[0].log =====\n" . ($text // "(Lyrion's $which->[0].log couldn't be read)");
	}
	my $body = join("\n", map { Plugins::MallardHelper::Scrub::scrub($_) } split /\n/, join("\n", @out), -1) . "\n";
	line('info', 'diagnostics', 'diagnostic log downloaded (' . int(length($body) / 1024 + 0.5) . ' KB)') if on();
	utf8::encode($body);
	my $name = 'mallard-log-' . POSIX::strftime('%Y%m%d%H%M', gmtime $t) . '.txt';
	$done->(200, \$body, { 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Disposition' => qq{attachment; filename="$name"}, 'Cache-Control' => 'no-store, no-transform' });
}

1;
