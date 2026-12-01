package Plugins::MallardHelper::DisplayVideo;

# THE WALL DISPLAY'S MUTED CLIP, IN THE PLUGIN (bug-list item 70, Step 5): lib/displayvideo.js — Dailymotion's public
# data API first, then iTunes music-video previews; which answer is the track's video (its words in the title, by the
# artist, not junk, a plausible length). Pure: lib/plugin-parity-smart.test.js holds it to the server's.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

our $DM_BASE = $ENV{MDR_DM_BASE} || 'https://api.dailymotion.com';
our $ITUNES_BASE = $ENV{MDR_ITUNES_BASE} || 'https://itunes.apple.com';
my $W = $Plugins::MallardHelper::JS::W;
my $BAD = qr/(?<![$W])(?:audio|lyric|lyrics|visuali[sz]er|cover|reaction|remix|sped|slowed|8d|karaoke|instrumental|full album|teaser|trailer|interview)(?![$W])/i;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { my $v = shift; _t($v) ? Plugins::MallardHelper::JS::str($v) : '' }
sub _n { my $n = Plugins::MallardHelper::Search::normalize(shift); defined $n ? $n : '' }
sub _k { my $k = Plugins::MallardHelper::Search::artistKey(shift); defined $k ? $k : '' }

sub videoDurationOk {
	my ($v, $t) = @_;
	return 1 unless defined $v;
	return 0 if $v < 45;
	return $v <= 15 * 60 ? 1 : 0 unless _t($t);
	my $cap = $t * 2.5; $cap = $t + 8 * 60 if $t + 8 * 60 > $cap;
	return $v <= $cap ? 1 : 0;
}

sub dailymotionUrl { my ($a, $t) = @_; "$DM_BASE/videos?search=" . Plugins::MallardHelper::JS::encodeURIComponent("$a $t") . '&fields=id,title,duration,owner.screenname,allow_embed&limit=10&sort=relevance' }
sub itunesUrl { my ($a, $t) = @_; "$ITUNES_BASE/search?term=" . Plugins::MallardHelper::JS::encodeURIComponent("$a $t") . '&entity=musicVideo&limit=10' }

sub dailymotionPick {
	my ($json, $artist, $track, $secs) = @_;
	my $ak = _k($artist);
	my @tokens = grep { length($_) > 2 } split / /, _n($track);
	for my $v (@{ ref $json eq 'HASH' && ref $json->{list} eq 'ARRAY' ? $json->{list} : [] }) {
		next unless ref $v eq 'HASH' && _t($v->{id});
		next if Plugins::MallardHelper::JS::isBool($v->{allow_embed}) && !${ $v->{allow_embed} };
		my $title = _s($v->{title});
		my $titleN = _n($title);
		(my $titleK = $titleN) =~ s/[^a-z0-9]+//g;
		my $ownerK = _k(_s($v->{'owner.screenname'}));
		next if $title =~ $BAD;
		next if grep { index($titleN, $_) < 0 } @tokens;
		next unless length $ak && (index($titleK, $ak) >= 0 || index($ownerK, $ak) >= 0);
		my $d = Plugins::MallardHelper::JS::num($v->{duration});
		next unless videoDurationOk(defined $d && $d == $d && $d ? $d : undef, $secs);
		my $id = Plugins::MallardHelper::JS::str($v->{id});
		return { provider => 'dailymotion', videoId => "dm:$id",
			embedUrl => 'https://www.dailymotion.com/embed/video/' . Plugins::MallardHelper::JS::encodeURIComponent($id) . '?autoplay=1&mute=1&controls=0&queue-enable=false&api=postMessage' };
	}
	return undef;
}

sub itunesPick {
	my ($json, $artist, $track) = @_;
	my $ak = _k($artist);
	my $tn0 = _n($track);
	for my $r (@{ ref $json eq 'HASH' && ref $json->{results} eq 'ARRAY' ? $json->{results} : [] }) {
		next unless ref $r eq 'HASH' && _t($r->{previewUrl});
		my $tn = _n(_s($r->{trackName}));
		my $k = _k(_s($r->{artistName}));
		next unless $tn eq $tn0 || index($tn, $tn0) == 0 || index($tn0, $tn) == 0;
		next unless length $ak && length $k && ($k eq $ak || index($k, $ak) >= 0 || index($ak, $k) >= 0);
		return { provider => 'itunes', videoId => 'it:' . Plugins::MallardHelper::JS::str(_t($r->{trackId}) ? $r->{trackId} : $r->{previewUrl}), videoUrl => $r->{previewUrl} };
	}
	return undef;
}

1;
