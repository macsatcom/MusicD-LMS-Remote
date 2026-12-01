package Plugins::MallardHelper::Scrub;

# A LOG LINE WITHOUT WHAT IS THE OWNER'S ALONE, IN THE PLUGIN (bug-list item 70, Step 5): lib/scrub.js (and Mallard's
# LogRedact.kt) — keys, tokens and passwords, a URL's login, emails, internet (WAN) and Tailscale addresses and names, the
# user's own folder in a path; everything else kept. lib/plugin-parity-smart.test.js holds it to the server's. JavaScript's
# \w, \b and \d are ASCII: spelled out here.

use strict;
use utf8;
use Plugins::MallardHelper::JS;

my $W = $Plugins::MallardHelper::JS::W;
my $WSC = $Plugins::MallardHelper::JS::WSC;
my $WS = $Plugins::MallardHelper::JS::WS;
my $B = qr/(?:(?<=[$W])(?![$W])|(?<![$W])(?=[$W]))/;   # JavaScript's \b
my $HIDDEN = "[\x{2026}]";
my $URL_LOGIN = qr/(:\/\/)[^\/${WSC}:@]+:[^\/${WSC}@]+@/;
my $BEARER = qr/${B}(Bearer|Basic)$WS+[^${WSC}&,;]+/;
my $SECRET = qr/${B}([$W-]*(?:token|password|passwd|pwd|secret|apikey|api[_-]key|sig|signature|authorization|cookie))($WS*[=:]$WS*)(?!\[\x{2026}\])[^${WSC}&,;]+/i;
my $EMAIL = qr/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
my $LONG = qr/${B}[A-Za-z0-9_-]{32,}${B}/;
my $UUID = qr/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\z/;
my $IPV4 = qr/(?<![$W.])(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?:\/[0-9]{1,2})?(?![$W.])/;
my $H = '[0-9A-Fa-f]{1,4}';
my $IPV6 = qr/(?<![$W:])(?:(?:$H:){7}$H|(?:$H(?::$H){0,6})?::(?:$H(?::$H){0,6})?)(?:%[$W.-]+)?(?![$W:.])/;
my $TAILNET = qr/${B}[$W-]+(?:\.[$W-]+)*\.ts\.net${B}/;
my $HOME = qr/(?<![$W.])(\/home\/|\/Users\/|[A-Za-z]:\\Users\\)[^\/\\${WSC}]+/;

sub _v4 {
	my $s = shift;
	my @o = split /\./, (split /\//, $s)[0];
	return undef if grep { $_ > 255 } @o;
	my ($a, $b) = @o;
	my $home = $a == 0 || $a == 10 || $a == 127 || $a >= 224 || ($a == 169 && $b == 254) || ($a == 172 && $b >= 16 && $b <= 31)
		|| ($a == 192 && $b == 168) || ($a == 192 && $b == 0 && $o[2] == 0);
	return $home ? undef : $a == 100 && $b >= 64 && $b <= 127 ? '[tailscale]' : '[wan]';
}

sub _v6 {
	my $t = lc shift;
	return '[tailscale]' if index($t, 'fd7a:115c:a1e0:') == 0;
	my ($head) = split /:/, $t, 2;
	return undef unless defined $head && length $head;
	my ($hex) = $head =~ /^([0-9a-f]+)/ or return undef;   # parseInt(head, 16): its leading hex digits
	my $n = hex $hex;
	return $n >= 0x2000 && $n <= 0x3fff ? '[wan]' : undef;
}

# [s] without what is the owner's alone.
sub scrub {
	my $t = Plugins::MallardHelper::JS::str(shift);
	$t =~ s/$URL_LOGIN/$1$HIDDEN\@/g;
	$t =~ s/$BEARER/$1 $HIDDEN/g;
	$t =~ s/$SECRET/$1$2$HIDDEN/g;
	$t =~ s/$EMAIL/[email]/g;
	$t =~ s/$LONG/my $m = $&; $m =~ $UUID ? $m : $HIDDEN/ge;
	$t =~ s/$IPV4/my $m = $&; _v4($m) \/\/ $m/ge;
	$t =~ s/$IPV6/my $m = $&; _v6($m) \/\/ $m/ge;
	$t =~ s/$TAILNET/[tailscale]/g;
	$t =~ s/$HOME/$1\[user]/g;
	return $t;
}

1;
