package Plugins::MallardHelper::ApiImages;

# COVERS, SERVED BY LYRION (bug-list item 70, Step 5): GET /mallard/api/image/<key>?size= — a port of the server's
# /api/image. Lyrion already serves every cover at any size and keeps it (its own artwork cache, and its imageproxy for a
# remote picture), so the plugin answers with a REDIRECT to that address: no bytes pass through the plugin, nothing is
# resized or kept here. coverPath is lib/coverpath.js's, held to it by lib/plugin-parity-apps.test.js. A cover the plugin
# keeps ("art-…", ArtStore.pm: chosen by hand, or found for an album with none) is its own bytes.

use strict;
use Encode ();
use MIME::Base64 ();
use Plugins::MallardHelper::JS;

sub patterns { (['GET', qr{^image/([^/]+)$}, \&_image]) }
sub routes { ('icon' => \&_icon) }

# A PLUGIN'S ICON THROUGH THE APP'S OWN ROUTE (owner, 1 Dec: blank icons away from home): GET /mallard/api/icon?p=<path>,
# a menu row's image_path. Away, the tailnet lets in only the app — never Lyrion's own /plugins/… or /html/… — so the apps
# ask here, and the plugin reads the file the way Lyrion serves it (getStaticContent: from disk, no request, no sign-in).
# Only a picture under a plugin's html/images or Lyrion's html/images: nothing else Lyrion keeps is reachable this way.
my %TYPE = (png => 'image/png', jpg => 'image/jpeg', jpeg => 'image/jpeg', gif => 'image/gif', svg => 'image/svg+xml', webp => 'image/webp');
sub iconFile {
	my $p = shift // '';
	$p =~ s{^/}{};
	return undef if $p =~ m{\.\.|//|\\|%};
	return undef unless $p =~ m{^(?:plugins/[A-Za-z0-9_]+/html/images|html/images)/[A-Za-z0-9_.\-/]+\.(png|jpe?g|gif|svg|webp)$}i;
	$p =~ s{_[0-9]+x[0-9]+(?:_[A-Za-z])?(\.[A-Za-z]+)$}{$1};   # a size Lyrion's resizer would make: the original (the apps scale it)
	return $p;
}
my (%icons, @iconOrder);   # small and few: kept, the oldest let go past 300
sub _icon {
	my ($q, $done) = @_;
	my $file = iconFile(_q($q->{p})) or return $done->(404, { error => 'Not an icon' });
	my $body = $icons{$file};
	if (!defined $body) {
		my $r = eval { Slim::Web::HTTP::getStaticContent($file, {}) };
		$body = ref $r eq 'SCALAR' ? $$r : undef;
		return $done->(404, { error => 'No such icon' }) unless defined $body && length $body;
		push @iconOrder, $file; $icons{$file} = $body;
		delete $icons{ shift @iconOrder } while @iconOrder > 300;
	}
	my ($ext) = $file =~ /\.([A-Za-z]+)$/;
	$done->(200, \$body, { 'Content-Type' => $TYPE{ lc $ext } || 'application/octet-stream', 'Cache-Control' => 'public, max-age=86400' });
}

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _round { my $x = shift; my $r = int($x); $r += 1 if $x - $r >= 0.5; $r -= 1 if $x - $r < -0.5; $r }   # Math.round

# The size served: ?size=, 64–1200, 400 when not given (parseInt: its leading digits; none: NaN, as undef).
sub imageSize {
	my $v = shift;
	$v = Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '400';
	my $WS = $Plugins::MallardHelper::JS::WS;
	return undef unless $v =~ /^$WS*([+-]?[0-9]+)/;
	my $n = 0 + $1;
	return $n < 64 ? 64 : $n > 1200 ? 1200 : $n;
}

# A cover's path on Lyrion at [size] (clamped 32–2000; NaN as JavaScript prints it).
# A size asked for, up to the next of a few fixed ones (the owner's sluggish screens, 1 Dec): the apps ask for whatever a
# layout works out, and each new size was a new resize by Lyrion; at a few, Lyrion's own artwork cache answers most.
my @BUCKETS = (100, 150, 200, 300, 400, 600, 800, 1200);
sub bucket { my $n = shift; return $n unless defined $n; for (@BUCKETS) { return $_ if $n <= $_ } return $BUCKETS[-1] }

sub coverPath {
	my ($coverId, $size) = @_;
	$size = 300 if @_ < 2;
	my $s = defined $size ? do { my $r = _round(0 + $size); $r < 32 ? 32 : $r > 2000 ? 2000 : $r } : 'NaN';
	my $id = Plugins::MallardHelper::JS::truthy($coverId) ? Plugins::MallardHelper::JS::str($coverId) : 'unknown';
	if (index($id, 'url-') == 0) {
		(my $b = substr($id, 4)) =~ tr{-_}{+/};
		my $remote = Encode::decode('UTF-8', MIME::Base64::decode_base64($b));   # a broken sequence as U+FFFD, as Buffer's
		if (length $remote) {
			return '/imageproxy/' . Plugins::MallardHelper::JS::encodeURIComponent($remote) . "/image_${s}x${s}_o.jpg";
		}
	}
	return "/music/$id/cover_${s}x${s}_o.jpg";
}

sub _image {
	my ($q, $done, $key) = @_;
	if (index($key, 'art-') == 0) {   # a cover the plugin keeps (ArtStore.pm): its own bytes, content-addressed
		my ($body, $type) = Plugins::MallardHelper::ArtStore::read($key);
		return $done->(404, undef) unless defined $body;
		return $done->(200, \$body, { 'Content-Type' => $type, 'Cache-Control' => 'public, max-age=604800, immutable' });
	}
	$done->(302, undef, { Location => coverPath($key, bucket(imageSize(_q($q->{size})))), 'Cache-Control' => 'public, max-age=604800, immutable' });
}

1;
