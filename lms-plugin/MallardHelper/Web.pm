package Plugins::MallardHelper::Web;

# A JSON GET on the web (bug-list item 70, Step 5: MusicBrainz, iTunes…), through Lyrion's own non-blocking HTTP client
# (Slim::Networking::SimpleAsyncHTTP: never a blocking fetch, Lyrion feeds its players from the same process), answered
# ONCE: [cb]->($data) or [cb]->(undef, $error) — a status that isn't 2xx, an answer that isn't JSON, or no answer in
# [timeout] seconds.

use strict;
use JSON::XS ();

my $json = JSON::XS->new->utf8;   # the body is bytes

sub getJson {
	my ($url, $headers, $timeout, $cb) = @_;
	my $answered = 0;
	my $once = sub { return if $answered++; $cb->(@_) };
	my $ok = eval {
		Slim::Networking::SimpleAsyncHTTP->new(
			sub { my $http = shift; my $data = eval { $json->decode($http->content // '') }; $data ? $once->($data) : $once->(undef, 'not JSON') },
			sub { my (undef, $error) = @_; $once->(undef, $error || 'no answer') },
			{ timeout => $timeout || 15, cache => 0 },
		)->get($url, %{ $headers || {} });
		1;
	};
	$once->(undef, "$@") unless $ok;
}

1;
