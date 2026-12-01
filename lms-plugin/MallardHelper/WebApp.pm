package Plugins::MallardHelper::WebApp;

# THE WEB APP, THE WALL AND THE SHELF, SERVED BY LYRION (bug-list item 70, Step 6). The plugin carries the server's own
# public/ folder as web/ (a link in the repository, files in the zip) and serves it on Lyrion's port, at the SAME
# root-absolute paths the page uses everywhere (/api/…, /style.css, /icons/…, /fonts/…, /shelf, /display), so the page
# is one copy for the server and the plugin and Mallard can point at Lyrion as it points at the server. Lyrion has none of
# these paths. ONLY the app's home cannot be "/" (Lyrion's own web UI): it is /mallard/, and each page served here carries
# <meta name="mallard-home"> so its links home go there (the server serves no such tag: home is "/").
#   /mallard/  the web app        /display  the wall        /shelf  the Shelf (shelf-off.html while it is off)
#   /<file>, /icons/…, /fonts/…   only names web/ holds (listed at start: a name Lyrion uses is never taken)
# Each file: its own Content-Type (Lyrion's types.conf has no woff2 or webmanifest), an ETag (304 when unchanged),
# "no-cache" as the server's express.static, gzip where the browser takes it.

use strict;
use utf8;
use File::Basename ();
use File::Spec::Functions qw(catdir catfile);

use constant HOME => '/mallard/';
my $DIR;
my %kept;   # path → { stamp, body, gz }
my %TYPES = (html => 'text/html; charset=utf-8', js => 'application/javascript; charset=utf-8', css => 'text/css; charset=utf-8',
	json => 'application/json; charset=utf-8', webmanifest => 'application/manifest+json; charset=utf-8', txt => 'text/plain; charset=utf-8',
	svg => 'image/svg+xml', png => 'image/png', jpg => 'image/jpeg', jpeg => 'image/jpeg', gif => 'image/gif', webp => 'image/webp',
	ico => 'image/x-icon', woff2 => 'font/woff2', woff => 'font/woff');
my %TEXT = map { ($_ => 1) } qw(html js css json webmanifest txt svg);

sub dir { $DIR }

sub init {
	$DIR = catdir(File::Basename::dirname($INC{'Plugins/MallardHelper/WebApp.pm'} || __FILE__), 'web');
	return unless -d $DIR && opendir(my $dh, $DIR);
	my (@dirs, @files);
	for my $n (sort readdir $dh) {
		next if $n =~ /^\./ || $n eq 'index.html';   # index.html is Lyrion's own name at the root: the app's is /mallard/
		-d catdir($DIR, $n) ? push(@dirs, $n) : push(@files, $n);
	}
	closedir $dh;
	my $re = join '|', (map { quotemeta($_) . '/' } @dirs), (map { quotemeta($_) . '$' } @files), 'display$', 'shelf$', 'mallard(?:/(?!api/).*)?$';
	Slim::Web::Pages->addRawFunction(qr{^/(?:$re)}, \&_handle);   # after Api.pm's: /mallard/api/ and /api/ stay the API's
}

# The file a path names (relative to web/), or undef.
sub fileFor {
	my $path = shift;
	return 'index.html' if $path eq '/mallard/' || $path eq '/mallard/index.html';
	return 'display.html' if $path eq '/display';
	return Plugins::MallardHelper::Settings::enabled((Plugins::MallardHelper::Store::doc('settings'))[0], 'shelf') ? 'shelf.html' : 'shelf-off.html' if $path eq '/shelf';
	(my $rel = $path) =~ s{^/(?:mallard/)?}{};
	return undef if !length $rel || $rel =~ m{(?:^|/)\.} || $rel =~ m{\\};   # no "..", no hidden files
	return $rel;
}

# [body] as this plugin serves it: a page told where home is; the manifest's home moved with it.
sub dress {
	my ($rel, $body) = @_;
	if ($rel =~ /\.html$/) { $body =~ s{(<head[^>]*>)}{$1\n  <meta name="mallard-home" content="${\ HOME}">}i }
	elsif ($rel eq 'manifest.webmanifest') { $body =~ s{("(?:id|start_url|scope)"\s*:\s*)"/"}{$1"${\ HOME}"}g }
	return $body;
}

sub _gzip {
	my $in = shift;
	my ($d) = Compress::Raw::Zlib::Deflate->new(-AppendOutput => 1, -Level => 6, -WindowBits => -Compress::Raw::Zlib::MAX_WBITS());
	my ($copy, $out) = ($in, '');
	return undef unless $d && $d->deflate($copy, $out) == Compress::Raw::Zlib::Z_OK() && $d->flush($out) == Compress::Raw::Zlib::Z_OK();
	return pack('CCCCVCC', 0x1F, 0x8B, 8, 0, 0, 0, 3) . $out . pack('VV', Compress::Raw::Zlib::crc32($in), length($in) % 4294967296);
}

# The file, read once while it is unchanged: { stamp, body, gz }, or undef.
sub _file {
	my $rel = shift;
	my $f = catfile($DIR, split m{/}, $rel);
	my @st = stat $f or return undef;
	return undef unless -f _;
	my $stamp = sprintf '%x-%x-%s', $st[9], $st[7], Plugins::MallardHelper::Plugin::VERSION();
	my $k = $kept{$rel};
	return $k if $k && $k->{stamp} eq $stamp;
	open(my $fh, '<:raw', $f) or return undef;
	local $/;
	my $body = dress($rel, scalar(<$fh>) // '');
	close $fh;
	my ($ext) = $rel =~ /\.([A-Za-z0-9]+)$/;
	my $gz = $TEXT{ lc($ext // '') } && length($body) > 1024 && eval { require Compress::Raw::Zlib; 1 } ? _gzip($body) : undef;
	return $kept{$rel} = { stamp => $stamp, body => $body, gz => $gz, type => $TYPES{ lc($ext // '') } || 'application/octet-stream' };
}

sub _handle {
	my ($client, $response) = @_;
	my $req = $response->request;
	my $path = $req->uri->path;
	my $send = sub {
		my ($code, $body, %h) = @_;
		return unless $client->connected;
		$response->code($code);
		$response->header($_ => $h{$_}) for sort keys %h;
		$response->header('Connection' => 'close');
		$response->content($req->method eq 'HEAD' ? '' : $body // '');
		$response->header('Content-Length' => length($body // ''));
		$client->send_response($response);
		Slim::Web::HTTP::closeHTTPSocket($client);
	};
	return $send->(405, '', 'Allow' => 'GET, HEAD') unless $req->method eq 'GET' || $req->method eq 'HEAD';
	return $send->(301, '', 'Location' => HOME) if $path eq '/mallard';
	my $rel = fileFor($path);
	my $file = defined $rel ? _file($rel) : undef;
	return $send->(404, 'Not found', 'Content-Type' => 'text/plain; charset=utf-8') unless $file;
	my $etag = qq{"$file->{stamp}"};
	my %h = ('Content-Type' => $file->{type}, 'Cache-Control' => 'no-cache', 'ETag' => $etag, 'Vary' => 'Accept-Encoding');
	my $inm = $req->header('If-None-Match') // '';
	return $send->(304, '', %h) if length $inm && grep { $_ eq $etag || $_ eq '*' } map { (my $t = $_) =~ s/^\s+|\s+$//g; $t } split /,/, $inm;
	return $send->(200, $file->{gz}, %h, 'Content-Encoding' => 'gzip') if $file->{gz} && ($req->header('Accept-Encoding') // '') =~ /\bgzip\b/i;
	$send->(200, $file->{body}, %h);
}

1;
