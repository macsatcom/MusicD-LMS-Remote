package Plugins::MallardHelper::Pitchfork;

# AN ALBUM'S PITCHFORK SCORE, IN THE PLUGIN (bug-list item 70, Step 5): lib/pitchfork.js's reviewAddress, judgeReview
# and fetchPitchfork — the review's address guessed from the primary artist's and the album's slugs, the page read for
# its score and Best New Music flag. COMPLIANCE (UK law): the review's TEXT is read only inside judgeReview, to check whose
# review it is, and never kept, returned or logged. One request a second (Gate.pm), every answer kept for the run, as the
# server's. lib/plugin-parity-apps.test.js holds the pure half to the server's. Change one, change both.

use strict;
use utf8;
use JSON::XS ();
use Plugins::MallardHelper::Fold;
use Plugins::MallardHelper::Gate;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Web;

use constant UA => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
my $WS = $Plugins::MallardHelper::JS::WS;
my %NAMED = (amp => '&', lt => '<', gt => '>', quot => '"', apos => "'", copy => "\x{a9}", reg => "\x{ae}", trade => "\x{2122}", nbsp => ' ',
	hellip => '...', mdash => "\x{2014}", ndash => "\x{2013}", lsquo => "\x{2018}", rsquo => "\x{2019}", ldquo => "\x{201c}", rdquo => "\x{201d}", deg => "\x{b0}");
my $gate = Plugins::MallardHelper::Gate->new(1);
my %kept;   # "title||artist" → the answer (undef: none)
my $json = JSON::XS->new;   # the page is text already

sub _s { my $v = shift; Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' }   # String(v || "")
sub _cp { no warnings; my $n = shift; $n == $n && $n >= 0 && $n <= 0x10FFFF ? chr($n) : '' }

# Pitchfork's own fold: lower case, accents off, words of a–z 0–9.
sub normalize {
	my $s = Plugins::MallardHelper::Fold::nfkd(lc _s(shift));
	$s =~ s/[\x{300}-\x{36f}]//g;
	$s =~ s/[^a-z0-9]+/ /g;
	$s =~ s/$WS+/ /g;
	return Plugins::MallardHelper::JS::trim($s);
}

# The first word, a leading article skipped ("the who" → "who").
sub firstSignificantToken { my @t = grep { length } split / /, normalize(shift); @t > 1 && $t[0] =~ /^(?:the|a|an)\z/ ? $t[1] : $t[0] // '' }

sub slug {
	my $s = Plugins::MallardHelper::Fold::nfkd(lc _s(shift));
	$s =~ s/[\x{300}-\x{36f}]//g;   # accents off (Björk → bjork, as Pitchfork's addresses)
	$s =~ s/'//g;
	$s =~ s/[^a-z0-9${Plugins::MallardHelper::JS::WSC}\-]/ /g;
	$s =~ s/$WS+/-/g;
	$s =~ s/-+/-/g;
	$s =~ s/^-+|-+\z//g;
	return $s;
}

sub _decode {
	my $s = shift;
	return '' unless Plugins::MallardHelper::JS::truthy($s);
	$s = Plugins::MallardHelper::JS::str($s);
	{ no warnings; $s =~ s/&#x([0-9a-fA-F]+);?/_cp(hex $1)/ge; }
	$s =~ s/&#([0-9]+);?/_cp(0 + $1)/ge;
	$s =~ s/&([a-zA-Z][a-zA-Z0-9]*);?/exists $NAMED{ lc $1 } ? $NAMED{ lc $1 } : $&/ge;
	return $s;
}

sub _strip {
	my $s = _s(shift);
	$s =~ s/<script[\s\S]*?<\/script>/ /gi;
	$s =~ s/<style[\s\S]*?<\/style>/ /gi;
	$s =~ s/<br$WS*\/?$WS*>/\n/gi;
	$s =~ s/<\/?p[^>]*>/\n\n/gi;
	$s =~ s/<[^>]+>//g;
	$s = _decode($s);
	$s =~ s/\n[ \t]+/\n/g;
	$s =~ s/\n{3,}/\n\n/g;
	$s =~ s/[ \t]+/ /g;
	return Plugins::MallardHelper::JS::trim($s);
}

# Where a review of [title] by [artist] would be, or undef: { url, primaryArtist }.
sub reviewAddress {
	my ($title, $artist) = @_;
	my ($primary) = split /$WS*[\/,&+]$WS*|$WS+feat\.?$WS+|$WS+featuring$WS+|$WS+ft\.?$WS+/i, _s($artist), -1;
	$primary = Plugins::MallardHelper::JS::trim($primary // '');
	my ($a, $t) = (slug($primary), slug($title));
	return undef unless length $a && length $t;
	return { url => ($ENV{MDR_PF_BASE} || 'https://pitchfork.com') . "/reviews/albums/$a-$t/", primaryArtist => $primary };
}

# What a review page says of the album: { score, isBestNewMusic }, or undef (nothing on it, or another artist's review).
# COMPLIANCE: the review's text is read here only, to check whose review it is.
sub judgeReview {
	my ($html, $primaryArtist) = @_;
	$html = _s($html);
	my $text;
	while ($html =~ /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) {
		my $obj = eval { $json->decode($1) };
		next unless ref $obj eq 'HASH' && ($obj->{'@type'} // '') eq 'Review' && Plugins::MallardHelper::JS::truthy($obj->{reviewBody});
		$text = Plugins::MallardHelper::JS::trim(_strip($obj->{reviewBody}));
		last;
	}
	my $score = $html =~ /"musicRating"$WS*:$WS*\{[^}]*?"score"$WS*:$WS*([0-9]+(?:\.[0-9]+)?)/ ? 0 + $1 : undef;
	my $best = $html =~ /"isBestNewMusic"$WS*:$WS*(true|false)/ && $1 eq 'true' ? \1 : \0;
	return undef if !length($text // '') && !defined $score;
	if (length($text // '')) {
		my $first = firstSignificantToken($primaryArtist);
		return undef if length $first && index(normalize($text), $first) < 0;
	}
	return { score => $score, isBestNewMusic => $best };
}

# A turn at pitchfork.com, one a second for every request the plugin makes there (the listings too).
sub slot { $gate->slot(@_) }

# The album's score, to [cb]: { score, isBestNewMusic, url, source }, or undef (no guess, no page, another artist's).
sub lookup {
	my ($title, $artist, $cb) = @_;
	my $key = normalize($title) . '||' . normalize($artist);
	return $cb->($kept{$key}) if exists $kept{$key};
	my $at = reviewAddress($title, $artist) or do { $kept{$key} = undef; return $cb->(undef) };
	$gate->slot(sub {
		Plugins::MallardHelper::Web::getText($at->{url}, { 'User-Agent' => UA, 'Accept-Language' => 'en-US,en;q=0.9' }, 15, sub {
			my $html = shift;
			my $judged = defined $html ? judgeReview($html, $at->{primaryArtist}) : undef;
			$kept{$key} = $judged ? { %$judged, url => $at->{url}, source => 'Pitchfork' } : undef;
			$cb->($kept{$key});
		});
	});
}

1;
