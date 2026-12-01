package Plugins::MallardHelper::Api;

# THE MALLARD API, SERVED BY LYRION (bug-list item 70, Step 3): /mallard/api/… answered by the plugin, in the server's
# own shapes, so the apps can be pointed at Lyrion route by route. lib/plugin-api.e2e (the scratch harness) asks the
# server and the plugin the same questions against one real Lyrion and compares the answers.
#   GET /mallard/api/status            { app: "mallard", version, albums, ready }
#   GET /mallard/api/search?q=&limit=  as /api/search (labels come with the label work)
#   GET /mallard/api/library/albums    as /api/library/albums (lib/libraryview.js)
#   GET /mallard/api/library/facets    as /api/library/facets

use strict;
use JSON::XS::VersionOneAndTwo;
use Slim::Web::HTTP;
use Slim::Web::Pages;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Views;
use Plugins::MallardHelper::Store;

my $log;
my %GET;

sub init {
	$log = shift;
	%GET = ('status' => \&_status, 'search' => \&_search, 'library/albums' => \&_albums, 'library/facets' => \&_facets);
	Slim::Web::Pages->addRawFunction(qr{^/mallard/api/}, \&_handle);   # matched against the whole path, its "/" included (Tie::RegexpHash)
}

sub _send {
	my ($client, $response, $code, $data) = @_;
	return unless $client->connected;
	$response->code($code);
	$response->content_type('application/json; charset=utf-8');
	$response->header('Cache-Control' => 'no-store');
	$response->header('Connection' => 'close');
	$response->content(encode_json($data));
	$client->send_response($response);
	Slim::Web::HTTP::closeHTTPSocket($client);
}

# The query as the server's Express reads it: a repeated key is a list.
sub _query {
	my $uri = shift;
	my %q;
	my @pairs = $uri->query_form;
	while (my ($k, $v) = splice @pairs, 0, 2) {
		utf8::decode($v) unless utf8::is_utf8($v);
		if (exists $q{$k}) { $q{$k} = [ ref $q{$k} ? @{ $q{$k} } : $q{$k}, $v ] } else { $q{$k} = $v }
	}
	return \%q;
}

sub _handle {
	my ($client, $response) = @_;
	my $req = $response->request;
	my ($path) = $req->uri->path =~ m{^/?mallard/api/(.*?)/?$};
	my $fn = $req->method eq 'GET' ? $GET{ $path // '' } : undef;
	return _send($client, $response, 404, { error => 'No such route' }) unless $fn;
	my $q = _query($req->uri);
	eval { $fn->($q, sub { _send($client, $response, @_) }); 1 } or do {
		$log->error("mallard api $path: $@") if $log;
		_send($client, $response, 500, { error => 'The plugin failed: see Lyrion\'s log' });
	};
}

sub _plays { my ($p) = Plugins::MallardHelper::Store::doc('plays'); ref $p eq 'ARRAY' ? $p : [] }
sub _shownIndex { my $ix = shift; return { %$ix, records => $ix->{shown} || $ix->{records} } }
sub _int { my ($v, $d) = @_; return defined $v && "$v" =~ /^\s*(-?\d+)/ ? $1 + 0 : $d }

sub _status {
	my ($q, $done) = @_;
	my $ix = Plugins::MallardHelper::Index::current();
	$done->(200, { app => 'mallard', version => Plugins::MallardHelper::Plugin::VERSION(), ready => $ix ? \1 : \0, albums => $ix ? scalar @{ $ix->{records} } : 0 });
}

sub _search {
	my ($q, $done) = @_;
	my $term = $q->{query} // $q->{q} // ''; $term = $term->[0] if ref $term; $term =~ s/^\s+|\s+$//g;
	my $limit = _int($q->{limit}, 40); $limit = 40 unless $limit; $limit = 1 if $limit < 1; $limit = 60 if $limit > 60;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		return $done->(200, { query => $term, results => [], albums => [], labels => [], artists => [], indexed => scalar @{ $ix->{records} } }) unless length $term;
		my $results = Plugins::MallardHelper::Search::searchAlbums(_shownIndex($ix), $term, $limit);
		$done->(200, { query => $term, indexed => scalar @{ $ix->{records} }, results => $results, albums => $results, labels => [],
			artists => [ map { { name => $_ } } @{ Plugins::MallardHelper::Search::searchArtists($ix, $term, 8) } ] });
	});
}

sub _albums {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $view = Plugins::MallardHelper::Views::libraryView(shift, $q, _plays(), time() * 1000);
		my $total = @$view;
		my $offset = _int($q->{offset}, 0); $offset = 0 if $offset < 0; $offset = $total if $offset > $total;
		my $count = _int($q->{count}, 60) || 60; $count = 1 if $count < 1; $count = 200 if $count > 200;
		my $end = $offset + $count - 1; $end = $total - 1 if $end > $total - 1;
		$done->(200, { albums => [ map { Plugins::MallardHelper::Views::albumOut($_) } @$view[$offset .. $end] ], offset => $offset, total => $total });
	});
}

sub _facets {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub { $done->(200, Plugins::MallardHelper::Views::facets(shift, _plays(), time() * 1000)) });
}

1;
