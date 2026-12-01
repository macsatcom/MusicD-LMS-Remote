package Plugins::MallardHelper::Covers;

# FINDING AN ALBUM'S COVER, THE PURE HALF (bug-list item 70, Step 5): lib/albumart.js's albumKeyOf, caaReleaseUrl,
# caaReleaseGroupUrl, artKeyFor, rgMatch, itunesMatch and maiCovers — the album's identity in the store, Cover Art
# Archive's addresses, a stored cover's content-addressed key, which MusicBrainz release group and which iTunes album
# are this one, and Music & Artist Information's candidates. lib/plugin-parity-apps.test.js holds them to the server's.

use strict;
use Digest::SHA1 ();
use Encode ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

sub _s { my $v = shift; Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' }
sub _n { Plugins::MallardHelper::Search::normalize(shift) // '' }
sub _ak { Plugins::MallardHelper::Search::artistKey(shift) // '' }

sub albumKeyOf { my ($title, $artist) = @_; _n(_s($artist)) . '||' . _n(_s($title)) }
sub caaReleaseUrl { 'https://coverartarchive.org/release/' . Plugins::MallardHelper::JS::encodeURIComponent(shift) . '/front-1200' }
sub caaReleaseGroupUrl { 'https://coverartarchive.org/release-group/' . Plugins::MallardHelper::JS::encodeURIComponent(shift) . '/front-1200' }
sub artKeyFor { my ($aKey, $url) = @_; 'art-' . substr(Digest::SHA1::sha1_hex(Encode::encode('UTF-8', Plugins::MallardHelper::JS::str($aKey) . '|' . Plugins::MallardHelper::JS::str($url))), 0, 20) }

sub _folds { my ($k, $ak) = @_; length $k && length $ak && ($k eq $ak || index($k, $ak) >= 0 || index($ak, $k) >= 0) ? 1 : 0 }

# The release group of a MusicBrainz answer that is [title] by [artist], or undef.
sub rgMatch {
	my ($j, $title, $artist) = @_;
	my ($ak, $nt) = (_ak($artist), _n($title));
	for my $rg (@{ ref $j eq 'HASH' && ref $j->{'release-groups'} eq 'ARRAY' ? $j->{'release-groups'} : [] }) {
		next unless ref $rg eq 'HASH' && Plugins::MallardHelper::JS::truthy($rg->{id});
		my $score = Plugins::MallardHelper::JS::num($rg->{score});
		next if !defined $score || $score != $score || $score < 85;
		next unless _n(_s($rg->{title})) eq $nt;
		my $credit = join ' ', map { ref $_ eq 'HASH' ? (Plugins::MallardHelper::JS::truthy($_->{name}) ? $_->{name} : ref $_->{artist} eq 'HASH' && Plugins::MallardHelper::JS::truthy($_->{artist}{name}) ? $_->{artist}{name} : '') : '' }
			@{ ref $rg->{'artist-credit'} eq 'ARRAY' ? $rg->{'artist-credit'} : [] };
		return $rg->{id} if _folds(_ak($credit), $ak);
	}
	return undef;
}

# An iTunes answer's cover for [title] by [artist]: { url, source }, or undef.
sub itunesMatch {
	my ($j, $title, $artist) = @_;
	my ($nt, $ak) = (_n($title), _ak($artist));
	for my $r (@{ ref $j eq 'HASH' && ref $j->{results} eq 'ARRAY' ? $j->{results} : [] }) {
		next unless ref $r eq 'HASH' && Plugins::MallardHelper::JS::truthy($r->{artworkUrl100});
		next unless _n(_s($r->{collectionName})) eq $nt && _folds(_ak(_s($r->{artistName})), $ak);
		(my $url = Plugins::MallardHelper::JS::str($r->{artworkUrl100})) =~ s/100x100/600x600/;
		return { url => $url, source => 'iTunes' };
	}
	return undef;
}

# Music & Artist Information's albumcovers answer as candidates, each address made absolute by [absolute] (undef: dropped).
sub maiCovers {
	my ($r, $absolute) = @_;
	my (@out, %seen);
	for my $it (@{ ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] }) {
		my $u = $absolute->(ref $it eq 'HASH' ? $it->{url} : undef);
		next unless defined $u && length $u && !$seen{$u}++;
		push @out, { url => $u, source => (ref $it eq 'HASH' && Plugins::MallardHelper::JS::truthy($it->{credits}) ? Plugins::MallardHelper::JS::str($it->{credits}) : 'Music & Artist Information') };
	}
	return \@out;
}

# Lyrion-relative addresses ("imageproxy/…") made absolute on [base]; http(s) kept; anything else dropped.
sub absolute {
	my ($u, $base) = @_;
	return undef unless defined $u && !ref $u && !Plugins::MallardHelper::JS::isNum($u) && length $u;
	return $u if $u =~ m{^https?://}i;
	(my $rel = $u) =~ s{^/}{};
	return $rel =~ m{^(?:imageproxy|plugins|music|html)/}i ? "$base/$rel" : undef;
}

# For the parity test.
sub _maiCovers { my ($r, $base) = @_; maiCovers($r, sub { absolute($_[0], $base) }) }

1;
