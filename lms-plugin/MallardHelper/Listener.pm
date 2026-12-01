package Plugins::MallardHelper::Listener;

# THE TAILNET'S ONE WAY INTO LYRION (bug-list item 70, Step 79; owner rule: "the tailnet reaches the app ONLY through a
# loopback port of its own … only from the owner's own nodes"; = the way-in half of lib/tailscale-routes.js). The engine
# (Tailscale.pm) passes the tailnet's requests to THIS listener — never to Lyrion's port, where loopback passes every
# check Lyrion has and would open its whole web interface, settings and JSON-RPC. Each request is let in only when:
#   - it carries this run's mark (X-Mallard-Via: the engine stamps it, dropping any the caller sent), so nothing else on
#     the machine can come in this way;
#   - its caller (X-Forwarded-For's LAST entry, the engine's own) is one of the owner's own nodes — or, while the engine
#     hasn't said them, in Tailscale's ranges (100.64.0.0/10, fd7a:115c:a1e0::/48);
#   - its path is the app's: allowed() (the engine's gate holds the same list, and refuses first).
# A request let in is then Lyrion's own to serve (its machinery: keep-alive, streaming, its sign-in), the caller known
# to the plugin's routes as viaTailnet (callerOf). Anything else is turned into a refusal (403) before Lyrion reads it.
#   init(), port(), callerOf($httpClient), allowed($path), tailnetRange($ip), lastForwarded($header)   (the last four pure)

use strict;
use Socket ();

my ($daemon, %caller);
my $REFUSED = '/mallard/tailnet-refused';
# The app's paths: the engine's gate prefixes (Tailscale.pm passes them) and, here, the exact forms.
our @PREFIXES = ('/api/', '/mallard/api/', '/music/', '/imageproxy/*');   # "*": the engine judges its RAW path (an encoded address inside)

# ---- pure ---------------------------------------------------------------------------------------------------------------
sub tailnetRange {
	my $ip = lc(shift // '');
	$ip =~ s/^::ffff://;
	return ($1 == 100 && $2 >= 64 && $2 <= 127) ? 1 : 0 if $ip =~ /^(\d+)\.(\d+)\.\d+\.\d+$/;
	return $ip =~ /^fd7a:115c:a1e0:/ ? 1 : 0;
}

sub lastForwarded {
	my @all = grep { length } map { my $s = $_; $s =~ s/^\s+|\s+$//g; $s } split /,/, (shift // '');
	my $ip = lc($all[-1] // '');
	$ip =~ s/^::ffff://;
	return $ip;
}

# The app's own: its API (both roots), a cover (Lyrion's /music/<id>/cover…, where the plugin's /api/image sends one),
# and Lyrion's image proxy — never a file download, a page, settings or JSON-RPC. Written plainly: no "..", no "//".
sub allowed {
	my $p = shift // '';
	return 0 if $p !~ m{^/} || $p =~ m{//|/\.\.?(?:/|$)|\\|%00};
	return 1 if $p =~ m{^/imageproxy/};   # an encoded address inside it (%2F…) is its own: Lyrion routes on the raw path
	return 0 if $p =~ m{%2[fF]|%5[cC]};
	return 1 if $p =~ m{^/(?:mallard/)?api/};
	return 1 if $p =~ m{^/music/[^/]+/cover[^/]*$};
	return 0;
}

# ---- the listener -------------------------------------------------------------------------------------------------------
sub init {
	eval { require HTTP::Daemon; 1 } or return;   # Lyrion bundles it; without it there is no way in (nothing opens)
	$daemon = HTTP::Daemon->new(LocalAddr => '127.0.0.1', LocalPort => 0, Listen => 32, ReuseAddr => 1) or return;
	Slim::Utils::Network::blocking($daemon, 0);
	Slim::Networking::Select::addRead($daemon, \&_accept);
	Slim::Web::HTTP::addCloseHandler(sub { delete $caller{ $_[0] } });
	Slim::Web::Pages->addRawFunction(qr{^\Q$REFUSED\E}, sub {
		my ($c, $r) = @_;
		$r->code(403); $r->content_type('text/plain; charset=utf-8'); $r->header('Connection' => 'close');
		$r->content("Lyrion only answers the Mallard app, from your own devices on your tailnet.\n");
		$c->send_response($r);
		Slim::Web::HTTP::closeHTTPSocket($c);
	});
}

sub port { $daemon ? $daemon->sockport : undef }

sub callerOf { my $c = shift; defined $c ? $caller{$c} : undef }

sub _accept {
	my $c = $daemon->accept('Plugins::MallardHelper::Listener::Conn') or return;
	Slim::Utils::Network::blocking($c, 0);
	binmode $c;
	$c->timeout(10);
	$Slim::Web::HTTP::peeraddr{$c} = '127.0.0.1';
	Slim::Networking::Select::addRead($c, \&Slim::Web::HTTP::processHTTP);
	Slim::Networking::Select::addError($c, \&Slim::Web::HTTP::closeStreamingSocket);
}

# Each request, as Lyrion reads it: let in, or turned into the refusal.
sub _judge {
	my ($c, $r) = @_;
	my $mark = Plugins::MallardHelper::Tailscale::mark();
	my $via = $r->header('X-Mallard-Via') // '';
	$r->remove_header('X-Mallard-Via');
	my $ip = lastForwarded($r->header('X-Forwarded-For'));
	my $own = Plugins::MallardHelper::Tailscale::ownIps();
	my $why = !defined $mark || $via ne $mark ? 'no engine mark'
		: !$ip || ($own ? !$own->{$ip} : !tailnetRange($ip)) ? "not one of your own devices ($ip)"
		: !allowed($r->uri->path) ? 'not the app' : '';
	if ($why) {
		delete $caller{$c};
		Slim::Utils::Log::logger('plugin.mallardhelper')->info('tailnet request refused: ' . $why . ' (' . $r->method . ' ' . $r->uri->path . ')');
		$r->uri($REFUSED);
		$r->method('GET');
		$r->content('');
		return $r;
	}
	$caller{$c} = $ip;
	return $r;
}

package Plugins::MallardHelper::Listener::Conn;
use strict;
our @ISA = ('Slim::Web::HTTP::ClientConn');   # Lyrion's (loaded by Lyrion; plain Perl reads this file's pure half)

sub get_request {
	my $self = shift;
	my $r = $self->SUPER::get_request(@_) or return undef;
	return Plugins::MallardHelper::Listener::_judge($self, $r);
}

1;
