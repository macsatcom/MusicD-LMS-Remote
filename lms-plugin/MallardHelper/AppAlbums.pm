package Plugins::MallardHelper::AppAlbums;

# A PLUGIN'S MENUS AS THE APP'S OWN SCREENS, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/appalbums.js — a
# plugin's own icon (glyph, drawn in brass), a menu that is mostly albums as the album grid, what isn't an album a line
# above it, an album or playlist opening as the album page, a streaming row's names, the library album a streaming row
# is. lib/plugin-parity.test.js holds it to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

sub glyphPath { my $p = shift; defined $p && !ref $p && !Plugins::MallardHelper::JS::isNum($p) && $p =~ m{^/} && $p !~ m{^/(?:music|imageproxy)/}i ? 1 : 0 }

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _kind { $_[0]{kind} // '' }
sub _type { my $it = shift; ref $it eq 'HASH' ? Plugins::MallardHelper::JS::str(Plugins::MallardHelper::JS::truthy($it->{type}) ? $it->{type} : '') : '' }

sub layoutOf {
	my ($rows, $items) = @_;
	return 'list' if @$rows < 4;
	my $tiles = grep { my $r = $rows->[$_]; (_kind($r) eq 'playable' || _kind($r) eq 'node') && (_t($r->{image_key}) || (_t($r->{image_path}) && !glyphPath($r->{image_path})))
		&& _type($items->[$_]) ne 'audio' } 0 .. $#$rows;
	return $tiles / @$rows >= 0.6 ? 'albums' : 'list';
}

sub markLines {
	my $rows = shift;
	for my $r (@$rows) {
		my $folder = _kind($r) eq 'node' && !$r->{album} && !_t($r->{image_key}) && glyphPath($r->{image_path});
		$r->{line} = \1 if (_kind($r) ne 'playable' && _kind($r) ne 'node') || $folder;
	}
}

sub albumRow { my ($row, $item) = @_; _kind($row) eq 'playable' && $row->{go} && _type($item) eq 'playlist' ? 1 : 0 }

# "Album\nArtist (Year)" (Qobuz), "Album\nArtist" (TIDAL), " [E]" after an explicit album's title: { title, artist, year }.
sub serviceNames {
	my $text = shift;
	my ($first, $second) = split /\n/, Plugins::MallardHelper::JS::str(Plugins::MallardHelper::JS::truthy($text) ? $text : ''), 3;
	return undef unless defined $first && length $first && defined $second && length $second;
	my $WS = $Plugins::MallardHelper::JS::WS;
	my ($artist, $year) = ($second, undef);
	if ($second =~ /^(.*?)$WS*\(([0-9]{4})\)$WS*$/s) { ($artist, $year) = ($1, 0 + $2) }
	(my $title = $first) =~ s/$WS*\[E\]$WS*$//i;
	$title = Plugins::MallardHelper::JS::trim($title); $artist = Plugins::MallardHelper::JS::trim($artist);
	return length $title && length $artist ? { title => $title, artist => $artist, year => $year } : undef;
}

# The library album a streaming row is: by its service id in its favourites url, else its names (never a coin toss).
sub serviceAlbumFinder {
	my ($records, $byName) = @_;
	return sub {
		my ($tag, $item) = @_;
		return undef unless ref $item eq 'HASH' && defined $item->{type} && !ref $item->{type} && $item->{type} eq 'playlist';
		my $url = ref $item->{presetParams} eq 'HASH' && Plugins::MallardHelper::JS::truthy($item->{presetParams}{favorites_url}) ? Plugins::MallardHelper::JS::str($item->{presetParams}{favorites_url}) : '';
		if ($url =~ m{^(qobuz|tidal|deezer)://album[:/]([A-Za-z0-9]+)}i) {
			my $ext = lc($1) . ":album:$2";
			my $r = Plugins::MallardHelper::Search::tableOf('extidRaw', $records->(), sub { my %m; $m{ $_->{extid} // '' } //= $_ for @{ $_[0] }; \%m })->{$ext};
			return $r if $r;
		}
		my $n = serviceNames(Plugins::MallardHelper::JS::truthy($item->{text}) ? $item->{text} : $item->{name});
		return $n ? $byName->($n->{title}, $n->{artist}) : undef;
	};
}

sub dressRows {
	my ($rows, $items, $quiet) = @_;
	for my $i (0 .. $#$rows) {
		my $row = $rows->[$i];
		$row->{glyph} = \1 if glyphPath($row->{image_path});
		# a release with its streaming matches on its page (ListenBrainz Fresh Releases', item 192): a tap opens the first
		$row->{release} = \1 if ref $items->[$i] eq 'HASH' && Plugins::MallardHelper::JS::truthy($items->[$i]{mpp_release}) && ($row->{kind} // '') eq 'node' && Plugins::MallardHelper::JS::truthy($row->{go}) && !$row->{album};
		next unless albumRow($row, $items->[$i]);
		$row->{album_page} = \1;
		my $it = $items->[$i];
		my $n = $quiet || Plugins::MallardHelper::JS::truthy($it->{mpp_title}) ? undef : serviceNames(Plugins::MallardHelper::JS::truthy($it->{text}) ? $it->{text} : $it->{name});
		if ($n) { $row->{title} = $n->{title}; $row->{subtitle} = $n->{artist}; $row->{year} = $n->{year} if $n->{year} }
	}
}

sub withService {
	my ($menu, $tag) = @_;
	if ($tag eq 'qobuz' || $tag eq 'tidal') { for my $row (@{ ($menu && $menu->{rows}) || [] }) { $row->{service} = $tag if $row->{album_page} && !_t($row->{url}) } }
	$menu->{tag} = $tag if $menu;
	return $menu;
}

1;
