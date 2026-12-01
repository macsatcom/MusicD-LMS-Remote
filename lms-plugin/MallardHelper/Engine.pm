package Plugins::MallardHelper::Engine;

# THE TAILSCALE ENGINE, FETCHED WHEN AWAY FROM HOME IS SWITCHED ON (bug-list item 70, Step 79; owner, 1 Dec: "Download
# on switch-on" — the plugin doesn't carry the engine, about 9 MB per platform). engine.txt names ONE build of
# .github/workflows/musicdnet-lyrion.yml (kept on the pre-release musicdnet-engine under its commit, never replaced) and
# each platform's file: its sha256 and sha1, zipped and unzipped. Only this machine's is downloaded; both checks pass
# before anything runs (sha256 where Perl has Digest::SHA, else sha1: Lyrion bundles only Digest::SHA1).
#   parse($text), archFor($binArch, $os, $machine), urlFor($build, $arch)         pure (lms-plugin/test/engine.t)
#   ensure($cb)   the engine on disk, checked: $cb->($path) or ->(undef, $why)

use strict;
use File::Path ();

our $BASE = $ENV{MALLARD_ENGINE_BASE} || 'https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/musicdnet-engine';
my $log;

sub init { $log = shift }

# ---- pure ---------------------------------------------------------------------------------------------------------------
# engine.txt: "build <sha7>", then the workflow's manifest lines "<bin sha256> <gz sha256> <gz bytes> <arch>[.exe] <bin sha1>
# <gz sha1>". → { build, files => { arch => { bin256, gz256, size, exe, bin1, gz1 } } }; undef when it doesn't read.
sub parse {
	my $text = shift // '';
	my %out = (files => {});
	for my $l (split /\r?\n/, $text) {
		next if $l =~ /^\s*(?:#|$)/;
		if ($l =~ /^build\s+([0-9a-f]{7,40})\s*$/) { $out{build} = $1; next }
		my ($b256, $g256, $size, $name, $b1, $g1) = split ' ', $l;
		return undef unless defined $g1 && $b256 =~ /^[0-9a-f]{64}$/ && $g256 =~ /^[0-9a-f]{64}$/ && $size =~ /^\d+$/
			&& $b1 =~ /^[0-9a-f]{40}$/ && $g1 =~ /^[0-9a-f]{40}$/ && $name =~ /^([A-Za-z0-9_-]+?)(\.exe)?$/;
		$out{files}{$1} = { bin256 => $b256, gz256 => $g256, size => 0 + $size, exe => $2 ? 1 : 0, bin1 => $b1, gz1 => $g1 };
	}
	return $out{build} && %{ $out{files} } ? \%out : undef;
}

# This machine's platform, as the workflow names its builds: from Lyrion's binArch (Slim::Utils::OSDetect details), Perl's
# $^O, and the machine (uname -m) where those don't say (a Mac's CPU; a 32-bit Lyrion on a 64-bit PC). Undef: none.
sub archFor {
	my ($binArch, $os, $machine) = map { defined $_ ? $_ : '' } @_;
	return 'MSWin32-x64-multi-thread' if $os eq 'MSWin32' && $binArch =~ /x64|x86_64|amd64/i;
	return $machine =~ /arm64|aarch64/i ? 'darwin-arm64' : 'darwin-x86_64' if $os eq 'darwin';
	return undef unless $os eq 'linux';
	return 'x86_64-linux' if $binArch =~ /^x86_64-linux/ || ($binArch =~ /^i386-linux/ && $machine =~ /x86_64|amd64/);
	return 'i386-linux' if $binArch =~ /^i386-linux/;
	return 'aarch64-linux' if $binArch =~ /^aarch64-linux/;
	return 'armhf-linux' if $binArch =~ /^armhf-linux/;
	return 'arm-linux' if $binArch =~ /^arm-linux/;
	return undef;
}

sub urlFor { my ($build, $arch) = @_; "$BASE/musicdnet-$build-$arch.gz" }

# ---- on disk ------------------------------------------------------------------------------------------------------------
sub _dir { (Slim::Utils::Prefs::dir() || '.') . '/plugin/mallard-tailscale' }

our $PIN;   # engine.txt beside this file (a test loading the plugin through a hook names it)
sub pinned {
	my $f = $PIN || do { my $x = __FILE__; $x =~ s{[^/\\]+$}{engine.txt}; $x };
	open(my $fh, '<', $f) or return undef;
	local $/; my $t = <$fh>; close $fh;
	return parse($t);
}

sub _arch {
	my $d = eval { Slim::Utils::OSDetect::details() } || {};
	my $m = $^O eq 'MSWin32' ? '' : (eval { my $u = `uname -m 2>/dev/null`; chomp $u; $u } || '');
	return archFor($d->{binArch}, $^O, $m);
}

# The hex digest of [file]: sha256 where Perl has it, else sha1. → (kind, hex)
sub digest {
	my $file = shift;
	open(my $fh, '<', $file) or return ();
	binmode $fh;
	my ($kind, $d) = eval { require Digest::SHA; ('sha256', Digest::SHA->new(256)) };
	($kind, $d) = ('sha1', do { require Digest::SHA1; Digest::SHA1->new }) unless $d;
	$d->addfile($fh);
	close $fh;
	return ($kind, $d->hexdigest);
}

sub _matches { my ($file, $want256, $want1) = @_; my ($k, $h) = digest($file); defined $h && $h eq ($k eq 'sha256' ? $want256 : $want1) }

# [gz] unpacked to [out] (gzip by hand over Compress::Raw::Zlib, as Lyrion's own: never IO::Uncompress). 1 or 0.
sub gunzip {
	my ($gz, $out) = @_;
	require Compress::Raw::Zlib;
	my ($in, $o);
	open($in, '<', $gz) or return 0;
	open($o, '>', $out) or return 0;
	binmode $in; binmode $o;
	my ($z, $st) = Compress::Raw::Zlib::Inflate->new(-WindowBits => Compress::Raw::Zlib::WANT_GZIP());
	my $ok = $z ? 1 : 0;
	my $buf;
	while ($ok && read($in, $buf, 65536)) {
		my $outb;
		$st = $z->inflate($buf, $outb);
		print {$o} $outb if defined $outb && length $outb;
		last if $st == Compress::Raw::Zlib::Z_STREAM_END();
		$ok = 0 if $st != Compress::Raw::Zlib::Z_OK();
	}
	$ok = 0 unless defined $st && $st == Compress::Raw::Zlib::Z_STREAM_END();
	close $in; close $o or $ok = 0;
	unlink $out unless $ok;
	return $ok;
}

my @waiting;
# The engine on disk, checked against engine.txt: [cb]->(path), downloading it first when it isn't there; ->(undef, why).
sub ensure {
	my $cb = shift;
	my $pin = pinned() or return $cb->(undef, "this plugin names no engine build");
	my $arch = _arch() or return $cb->(undef, "there is no Tailscale engine for this system ($^O)");
	my $f = $pin->{files}{$arch} or return $cb->(undef, "this build has no engine for $arch");
	my $dir = _dir() . '/bin';
	my $bin = "$dir/musicdnet-$pin->{build}-$arch" . ($f->{exe} ? '.exe' : '');
	return $cb->($bin) if -f $bin && _matches($bin, $f->{bin256}, $f->{bin1});
	push @waiting, $cb;
	return if @waiting > 1;   # one download, however often asked
	my $done = sub { my @r = @_; my @w = @waiting; @waiting = (); $_->(@r) for @w };
	File::Path::mkpath($dir) unless -d $dir;
	my $gz = "$bin.gz.part";
	unlink $gz;
	my $url = urlFor($pin->{build}, $arch);
	$log->info("Tailscale engine: downloading $url") if $log;
	# HTTP/1.1 (Lyrion's client asks 1.0 unless told: refused with 426 on the way to GitHub's downloads), followed through
	# its redirect to the file, written straight to disk. Lyrion's client calls a body that stops coming "done": the
	# size and the checksums below are what say it came whole.
	require HTTP::Request;   # Lyrion's (plain Perl reads this file's pure half without it)
	my $req = HTTP::Request->new(GET => $url);
	$req->protocol('HTTP/1.1');
	$req->header(Connection => 'close');
	Slim::Networking::Async::HTTP->new->send_request({ request => $req, saveAs => $gz, Timeout => 300,
		onBody => sub {
			my $http = shift;
			my $code = eval { $http->response->code } || 0;
			return $done->(undef, "couldn't download the engine: HTTP $code") unless $code == 200;
			return $done->(undef, "the engine download came back the wrong size") unless -s $gz && -s $gz == $f->{size};
			return $done->(undef, "the engine download didn't match the plugin's checksum") unless _matches($gz, $f->{gz256}, $f->{gz1});
			my $tmp = "$bin.part";
			return $done->(undef, "the engine download couldn't be unpacked") unless gunzip($gz, $tmp);
			unlink $gz;
			return $done->(undef, "the unpacked engine didn't match the plugin's checksum") unless _matches($tmp, $f->{bin256}, $f->{bin1});
			chmod 0755, $tmp;
			rename($tmp, $bin) or return $done->(undef, "couldn't keep the engine: $!");
			$log->info("Tailscale engine $pin->{build} for $arch ready") if $log;
			$done->($bin);
		},
		onError => sub { unlink $gz; $done->(undef, "couldn't download the engine: " . ($_[1] // 'no answer')) } });
}

1;
