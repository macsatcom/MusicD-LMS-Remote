package Plugins::MallardHelper::UrlGuard;

# THE PLUGIN'S SSRF GUARD (bug-list item 70, Step 5): lib/urlguard.js — a caller-chosen address fetched by the plugin
# (a cover to preview or save) must not point at loopback, private, link-local or ULA space (169.254.169.254, an internal
# service). The private-address rules are lib/urlguard.js's, held to it by lib/plugin-parity-apps.test.js. A name is
# resolved through Lyrion's own non-blocking resolver (Slim::Networking::Async::DNS), which answers ONE IPv4 address where
# the server's checks every address a name has; anything that can't be resolved is refused. ONE exemption, as the
# server's: Lyrion itself (the Music & Artist Information plugin's covers are served by it, on a private address).

use strict;
use Plugins::MallardHelper::JS;

my $OCT = qr/(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])/;

# net.isIP: 4, 6 or 0.
sub isIP {
	my $s = Plugins::MallardHelper::JS::str(shift // '');
	return 4 if $s =~ /^$OCT\.$OCT\.$OCT\.$OCT\z/;
	(my $v = $s) =~ s/%[^%]+\z//;   # a zone id
	return 0 unless $v =~ /:/ && $v =~ /^[0-9A-Fa-f:.]+\z/;
	return 0 if ($v =~ s/::/::/g) > 1 || $v =~ /:::/;
	my $tail4 = $v =~ s/:($OCT\.$OCT\.$OCT\.$OCT)\z/:0:0/ ? 1 : 0;
	return 0 if $v =~ /\./;
	my @g = split /:/, $v, -1;
	my $compressed = $v =~ /::/;
	@g = grep { length } @g if $compressed;
	return 0 if grep { !/^[0-9A-Fa-f]{1,4}\z/ } @g;
	return ($compressed ? @g <= 7 : @g == 8) ? 6 : 0;
}

sub isPrivateIPv4 {
	my @p = split /\./, Plugins::MallardHelper::JS::str(shift // ''), -1;
	return 1 if @p != 4 || grep { !/^[0-9]+\z/ || $_ > 255 } @p;   # malformed: unsafe
	my ($a, $b) = @p;
	return 1 if $a == 0 || $a == 10 || $a == 127;
	return 1 if $a == 169 && $b == 254;
	return 1 if $a == 172 && $b >= 16 && $b <= 31;
	return 1 if $a == 192 && $b == 168;
	return 1 if $a == 100 && $b >= 64 && $b <= 127;
	return 1 if $a >= 224;
	return 0;
}

sub isPrivateIPv6 {
	(my $s = lc Plugins::MallardHelper::JS::str(shift // '')) =~ s/%.*\z//s;
	return 1 if $s eq '::1' || $s eq '::';
	return 1 if index($s, 'fe80') == 0 || index($s, 'fc') == 0 || index($s, 'fd') == 0;
	return isPrivateIPv4($1) if $s =~ /::ffff:([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)\z/;
	return 0;
}

sub ipIsPrivate { my $ip = shift; my $v = isIP($ip); $v == 4 ? isPrivateIPv4($ip) : $v == 6 ? isPrivateIPv6($ip) : 1 }

# An http(s) URL's host (lower case, brackets off) and port, or undef when it isn't one.
sub hostPort {
	my $u = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(shift // ''));
	return undef unless $u =~ m{^(https?)://([^/?#]*)}i;
	my ($scheme, $auth) = (lc $1, $2);
	$auth =~ s/^.*\@//s;
	my ($host, $port) = $auth =~ /^\[([^\]]*)\](?::([0-9]*))?\z/ ? ($1, $2) : $auth =~ /^([^:]*)(?::([0-9]*))?\z/ ? ($1, $2) : (undef);
	return undef unless defined $host && length $host;
	return { scheme => $scheme, host => lc $host, port => (defined $port && length $port ? 0 + $port : $scheme eq 'https' ? 443 : 80) };
}

# Whether [url] is on Lyrion itself (its web port, at 127.0.0.1 — where ApiCovers builds its covers — or its own address).
sub lyrionHosted {
	my $hp = hostPort(shift) or return 0;
	my $port = eval { Slim::Utils::Prefs::preferences('server')->get('httpport') } || 9000;
	my %own = map { (lc($_) => 1) } grep { defined } ('127.0.0.1', eval { Slim::Utils::Network::serverAddr() });   # where the plugin builds Lyrion's covers, and Lyrion's own address
	return $own{ $hp->{host} } && $hp->{port} == $port ? 1 : 0;
}

# [cb]->() when [url] may be fetched (Lyrion itself, or a public address), else [cb]->($reason).
sub check {
	my ($url, $cb) = @_;
	return $cb->() if lyrionHosted($url);
	my $hp = hostPort($url) or return $cb->('only http/https URLs are allowed');
	my $host = $hp->{host};
	if (isIP($host)) { return ipIsPrivate($host) ? $cb->('URL points to a private/loopback address') : $cb->() }
	return $cb->('URL points to a private/loopback address') if $host =~ /^[0-9.]+\z|^0x/i;   # a numeric form WHATWG reads as an address: refused
	my $answered = 0;
	my $once = sub { return if $answered++; $cb->(@_) };
	eval {
		Slim::Networking::Async::DNS->resolve({ host => $host,
			cb => sub { my $addr = shift; defined $addr && !ipIsPrivate($addr) ? $once->() : $once->('URL resolves to a private/loopback address') },
			ecb => sub { $once->('could not resolve host') } });
		1;
	} or $once->('could not resolve host');
}

1;
