package Plugins::MallardHelper::MaiSource;

# WHERE A REVIEW OR A BIOGRAPHY IS FROM (owner, 4 Dec, item 200: "(Source: Wikipedia)", as Material shows it, not only the
# Music & Artist Information plugin that fetched it) = lib/maisource.js: the plugin asked with `html:1` says it in a
# "<div>(Source: Wikipedia)</div>" line (Lyrion's SOURCE and COLON strings, translated) and lists the source's page under
# "More online sources"; a Last.fm biography carries Last.fm's own link instead. parse takes the line and the list out and
# gives the text plain (ArtistInfo.pm's rules), the source's name and its page. lib/plugin-parity-apps.test.js holds the
# two copies together. Change one, change both.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::ArtistInfo;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _squash { my $s = lc shift; $s =~ s/[^a-z0-9]//g; $s }

# { text, origin, originUrl } of the plugin's `html:1` answer: text undef for a one-liner, origin and originUrl undef when
# it doesn't say.
sub parse {
	my $s = _t($_[0]) ? Plugins::MallardHelper::JS::str($_[0]) : '';
	$s =~ s/<link(?![A-Za-z0-9_])[^>]*>//gi;
	my $links = '';
	$s =~ s/<h4>[^<]*<\/h4>[ \t\r\n]*<ul class="maiExternalLinksList">([\s\S]*?)<\/ul>/$links .= $1; ''/gie;
	my ($origin, $url);
	if ($s =~ /^([\s\S]*)<div>\(([^()<>:\x{FF1A}]*)[:\x{FF1A}][ \t]*([^()<>:\x{FF1A}]+?)[ \t]*\)<\/div>/i) {
		my ($before, $name, $len) = ($1, $3, length $&);
		$origin = $name;
		$s = $before . substr($s, $len);
		my $want = _squash($origin);
		while ($links =~ /<a href="([^"]*)"/gi) {
			my $href = $1;
			my ($host) = $href =~ m{^https?://([^/?#]+)}i;
			if (length $want && defined $host && index(_squash($host), $want) >= 0) { $url = $href; last }
		}
	}
	elsif ($s =~ m{<a href="(https?://(?:www\.)?last\.fm/[^"]*)"}i) {
		($origin, $url) = ('Last.fm', $1);
	}
	# a paragraph's end is a blank line, so unwrapLines keeps the paragraphs and joins only what was wrapped
	$s =~ s/(<\/(?:p|h[0-9]|ul|ol)>)/$1\n\n/gi;
	my $text = Plugins::MallardHelper::ArtistInfo::clampText(Plugins::MallardHelper::ArtistInfo::unwrapLines(Plugins::MallardHelper::ArtistInfo::stripHtml($s)));
	return { text => (_t($text) && Plugins::MallardHelper::ArtistInfo::u16len($text) >= 40 ? $text : undef), origin => $origin, originUrl => $url };
}

# The plugin's answer [r] for [field] (albumreview, biography) parsed, or undef: none, an `error`, or a one-liner.
sub maiRead {
	my ($r, $field) = @_;
	return undef unless ref $r eq 'HASH' && !_t($r->{error});
	my $raw = _t($r->{$field}) ? $r->{$field} : _t($r->{text}) ? $r->{text} : undef;
	return undef unless defined $raw;
	my $got = parse($raw);
	return defined $got->{text} ? $got : undef;
}

1;
