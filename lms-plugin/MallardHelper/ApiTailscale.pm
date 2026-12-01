package Plugins::MallardHelper::ApiTailscale;

# AWAY FROM HOME, SERVED BY LYRION (bug-list item 70, Step 79) — lib/tailscale-routes.js's routes, in its shapes, for
# both apps' Settings → Away from home:
#   GET  /mallard/api/tailscale               status (and the sign-in link while one is needed)
#   POST /mallard/api/tailscale/login         a sign-in link
#   POST /mallard/api/tailscale/logout        signed out; started afresh, waiting to be signed in
#   POST /mallard/api/tailscale/enable {on}   switched on (the engine downloaded first: Engine.pm) or off
#   POST /mallard/api/tailscale/identity {hostname, files: {name: base64}}   the move (Step 80): the server's node taken in
#        — only by a plugin with no node of its own, once the server has stopped (Tailscale.pm importIdentity)

use strict;
use Plugins::MallardHelper::Tailscale;

sub routes { ('tailscale' => sub { $_[1]->(200, Plugins::MallardHelper::Tailscale::status()) }) }
sub posts {
	('tailscale/login' => sub { Plugins::MallardHelper::Tailscale::login($_[1]) },
	 'tailscale/logout' => sub { Plugins::MallardHelper::Tailscale::logout($_[1]) },
	 'tailscale/enable' => \&_enable,
	 'tailscale/identity' => sub { Plugins::MallardHelper::Tailscale::importIdentity($_[0], $_[1]) })
}

sub _enable {
	my ($q, $done) = @_;
	my $on = $q->{on};
	return $done->(400, { error => 'on: true or false' }) unless ref $on && ref($on) =~ /Boolean/;   # a JSON true or false, nothing else
	Plugins::MallardHelper::Tailscale::setEnabled($on ? 1 : 0, $done);
}

1;
