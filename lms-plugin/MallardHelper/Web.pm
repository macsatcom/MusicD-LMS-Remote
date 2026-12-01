package Plugins::MallardHelper::Web;

# A GET on the web — JSON or a page's text — (bug-list item 70, Step 5: MusicBrainz, Pitchfork, iTunes…), through Lyrion's own non-blocking HTTP client
# (Slim::Networking::SimpleAsyncHTTP: never a blocking fetch, Lyrion feeds its players from the same process), answered
# ONCE: [cb]->($data) or [cb]->(undef, $error) — a status that isn't 2xx, an answer that isn't JSON, or no answer in
# [timeout] seconds.

use strict;
use Encode ();
use JSON::XS ();

my $json = JSON::XS->new->utf8;   # the body is bytes

# A page as text (its bytes read as UTF-8), to [cb]: ($text) or (undef, $error).
sub getText {
	my ($url, $headers, $timeout, $cb) = @_;
	_get($url, $headers, $timeout, sub { my ($body, $error) = @_; defined $body ? $cb->(Encode::decode('UTF-8', $body)) : $cb->(undef, $error) });
}

# A JSON answer, to [cb]: ($data) or (undef, $error).
sub getJson {
	my ($url, $headers, $timeout, $cb) = @_;
	_get($url, $headers, $timeout, sub { my ($body, $error) = @_; return $cb->(undef, $error) unless defined $body; my $data = eval { $json->decode($body) }; $data ? $cb->($data) : $cb->(undef, 'not JSON') });
}

sub _get {
	my ($url, $headers, $timeout, $cb) = @_;
	my $answered = 0;
	my $once = sub { return if $answered++; $cb->(@_) };
	my $ok = eval {
		Slim::Networking::SimpleAsyncHTTP->new(
			sub { my $http = shift; $once->($http->content // '') },
			sub { my (undef, $error) = @_; $once->(undef, $error || 'no answer') },
			{ timeout => $timeout || 15, cache => 0 },
		)->get($url, %{ $headers || {} });
		1;
	};
	$once->(undef, "$@") unless $ok;
}

1;
