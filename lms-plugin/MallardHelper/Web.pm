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

# An image, to [cb]: ($bytes, $type) — its type image/*, not empty, at most [max] bytes — or (undef, $error).
sub getImage {
	my ($url, $headers, $timeout, $max, $cb) = @_;
	_get($url, $headers, $timeout, sub {
		my ($body, $error, $type) = @_;
		return $cb->(undef, $error) unless defined $body;
		$type = lc((split /;/, $type // '')[0] // ''); $type =~ s/^\s+|\s+\z//g;
		return $cb->(undef, 'not an image: ' . ($type || 'unknown')) unless index($type, 'image/') == 0;
		return $cb->(undef, 'empty image') unless length $body;
		return $cb->(undef, 'image too large') if length($body) > $max;
		$cb->($body, $type);
	});
}

sub _get {
	my ($url, $headers, $timeout, $cb) = @_;
	my $answered = 0;
	my $once = sub { return if $answered++; $cb->(@_) };
	my $ok = eval {
		Slim::Networking::SimpleAsyncHTTP->new(
			sub { my $http = shift; $once->($http->content // '', undef, eval { $http->headers->content_type } // '') },
			sub { my ($http, $error) = @_; my $code = eval { $http->code } || (($error // '') =~ /^([1-5][0-9][0-9])\b/ ? $1 : undef);
				$once->(undef, $code && $code >= 300 ? "HTTP $code" : ($error || 'no answer')) },   # a status as fetch's callers say it ("HTTP 404")
			{ timeout => $timeout || 15, cache => 0 },
		)->get($url, %{ $headers || {} });
		1;
	};
	$once->(undef, "$@") unless $ok;
}

1;
