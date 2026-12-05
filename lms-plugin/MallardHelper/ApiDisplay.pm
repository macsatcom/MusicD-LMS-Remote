package Plugins::MallardHelper::ApiDisplay;

# THE WALL DISPLAY, SERVED BY LYRION (bug-list item 70, Step 5) — the server's routes:
#   GET|POST /mallard/api/settings/display   { enabled, seconds } (off by default; 5-60 s a slide, 10 by default)
#   GET      /mallard/api/display/content?zone=   what the wall rotates for the playing album: artist photos, the review and
#            the credited artists' biographies (Music & Artist Information), a muted clip (DisplayVideo.pm), more by the
#            artist and on the label from the library — each best-effort, kept six hours (200 albums)
# Refused while the wall is off (403).

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::DisplayVideo;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Web;

use constant KEEP => 6 * 60 * 60;
my (%kept, @order, %video);
my $n = 0;

sub routes { ('settings/display' => \&_get, 'display/content' => \&_content) }
sub posts { ('settings/display' => \&_set) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _settings { my ($s) = Plugins::MallardHelper::Store::view('settings'); ref $s eq 'HASH' ? $s : {} }
sub enabled { my $v = _settings()->{displayEnabled}; Plugins::MallardHelper::JS::isBool($v) && $$v ? 1 : 0 }
sub seconds { my $c = _settings()->{displaySeconds}; my $s = defined $c && !ref $c && "$c" =~ /^\s*([+-]?[0-9]+)/ ? 0 + $1 : undef; defined $s && $s >= 5 && $s <= 60 ? $s : 10 }

sub _get { my ($q, $done) = @_; $done->(200, { enabled => (enabled() ? \1 : \0), seconds => 0 + seconds() }) }

sub _set {
	my ($q, $done) = @_;
	my %patch;
	$patch{displayEnabled} = $q->{enabled} if Plugins::MallardHelper::JS::isBool($q->{enabled});
	if (defined $q->{seconds}) { my $c = $q->{seconds}; my $s = !ref $c && "$c" =~ /^\s*([+-]?[0-9]+)/ ? 0 + $1 : undef; $patch{displaySeconds} = $s if defined $s && $s >= 5 && $s <= 60 }
	if (%patch) { Plugins::MallardHelper::ApiSettings::_save(\%patch, $done) or return }
	$done->(200, { ok => \1, enabled => (enabled() ? \1 : \0), seconds => 0 + seconds() });
}

# [look]->(cb) answered within [secs], else undef.
sub _deadline {
	my ($secs, $look, $cb) = @_;
	my ($answered, $key) = (0, 'mallard-display-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $cb->(@_) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + $secs, \&_late, sub { $once->(undef) });
	$look->($once);
}
sub _late { my (undef, $fail) = @_; $fail->() }

# The track's clip: Dailymotion, then iTunes; a "none" kept half an hour, a clip for the run.
sub video {
	my ($artist, $track, $secs, $cb) = @_;
	return $cb->(undef) unless length($artist // '') && length($track // '');
	my $key = (Plugins::MallardHelper::Search::normalize($artist) // '') . '||' . (Plugins::MallardHelper::Search::normalize($track) // '');
	my $hit = $video{$key};
	return $cb->($hit->{v}) if $hit && ($hit->{v} || time() - $hit->{at} < 30 * 60);
	my $done = sub { my $v = shift; $video{$key} = { at => time(), v => $v }; $cb->($v) };
	Plugins::MallardHelper::Web::getJson(Plugins::MallardHelper::DisplayVideo::dailymotionUrl($artist, $track), {}, 8, sub {
		my $v = $_[0] ? Plugins::MallardHelper::DisplayVideo::dailymotionPick($_[0], $artist, $track, $secs) : undef;
		return $done->($v) if $v;
		Plugins::MallardHelper::Web::getJson(Plugins::MallardHelper::DisplayVideo::itunesUrl($artist, $track), {}, 8, sub { $done->($_[0] ? Plugins::MallardHelper::DisplayVideo::itunesPick($_[0], $artist, $track) : undef) });
	});
}

sub _tile { my $al = shift; +{ offset => 0 + $al->{offset}, title => $al->{title} || '', subtitle => $al->{subtitle} || '', image_key => $al->{image_key} || undef } }

sub _content {
	my ($q, $done) = @_;
	return $done->(403, { error => 'Wall display is turned off in Settings' }) unless enabled();
	my $zone = Plugins::MallardHelper::JS::str(_q($q->{zone}) // '');
	my $client = length $zone ? Slim::Player::Client::getClient($zone) : undef;
	my $st = $client ? eval { Plugins::MallardHelper::ApiZones::statusOf($client) } : undef;
	my $t = $st && ref $st->{track} eq 'HASH' ? $st->{track} : undef;
	my $empty = { artistPhotos => [], review => undef, bio => undef, bios => [], video => undef, moreAlbums => { artist => undef, label => undef } };
	return $done->(200, $empty) unless $t;
	my ($track, $artist, $album) = map { Plugins::MallardHelper::JS::truthy($_) ? Plugins::MallardHelper::JS::str($_) : '' } map { $t->{$_} } qw(title artist album);
	my $parts = Plugins::MallardHelper::Search::splitArtistNames($artist);
	my $primary = @$parts ? $parts->[0]{name} : $artist;
	my $N = sub { my $v = Plugins::MallardHelper::Search::normalize(shift); defined $v ? $v : '' };
	my $cacheKey = $N->($artist) . '||' . $N->($album) . '||' . $N->($track);
	my $hit = $kept{$cacheKey};
	return $done->(200, $hit->{data}) if $hit && time() - $hit->{at} < KEEP;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $npTitle = $N->($album);
		my ($npRec) = grep { $N->($_->{title}) eq $npTitle && index($N->($_->{subtitle} // ''), $N->($primary)) >= 0 } @{ $ix ? $ix->{records} : [] };
		my @credited = map { $_->{name} } @$parts; splice @credited, 3 if @credited > 3;
		my (%got, @bios);
		my $left = 3 + @credited;
		my $finish = sub {
			return if --$left;
			my @photos = @{ ($got{info} && $got{info}{photos}) || [] }; splice @photos, 4 if @photos > 4;
			my @b = map { +{ name => $_->{name}, text => $_->{text}, attribution => $_->{attribution}, origin => $_->{origin} } } grep { $_ } @bios;
			my $shown = $ix ? ($ix->{shown} || $ix->{records}) : [];
			my $ak = Plugins::MallardHelper::Search::artistKey($primary) // '';
			my @more;
			if (length $ak) {
				for my $al (@$shown) {
					last if @more >= 12;
					next if $N->($al->{title}) eq $npTitle;
					push @more, _tile($al) if grep { (defined $_->{k} && length $_->{k} ? $_->{k} : $_->{n}) eq $ak } @{ $al->{artistNames} || [] };
				}
			}
			my $label;
			my $lname = Plugins::MallardHelper::ApiLabels::labelFor($album, $artist);
			my $target = defined $lname && length $lname ? Plugins::MallardHelper::Labels::groupKey($lname) : '';
			if (length $target) {
				my @picks;
				for my $al (@$shown) {
					last if @picks >= 12;
					next if $N->($al->{title}) eq $npTitle;
					my $l = Plugins::MallardHelper::ApiLabels::labelFor($al->{title}, $al->{subtitle});
					next unless defined $l && length $l && Plugins::MallardHelper::Labels::groupKey($l) eq $target;
					push @picks, _tile($al);
				}
				$label = { name => Plugins::MallardHelper::Labels::canonicalName($lname), albums => \@picks } if @picks >= 3;
			}
			my $data = { artistPhotos => \@photos, review => ($got{review} ? { text => $got{review}{text}, attribution => $got{review}{attribution}, origin => $got{review}{origin} } : undef),
				bio => ($b[0] || undef), bios => \@b, video => $got{video},
				moreAlbums => { artist => (@more >= 3 ? { name => $primary, albums => \@more } : undef), label => $label } };
			delete $kept{$cacheKey}; @order = grep { $_ ne $cacheKey } @order;
			$kept{$cacheKey} = { at => time(), data => $data }; push @order, $cacheKey;
			delete $kept{ shift @order } while @order > 200;
			$done->(200, $data);
		};
		my $secs = Plugins::MallardHelper::JS::truthy($st->{duration}) ? $st->{duration} : (Plugins::MallardHelper::JS::truthy($t->{duration}) ? $t->{duration} : undef);
		video($primary, $track, $secs, sub { $got{video} = shift; $finish->() });
		_deadline(20, sub { Plugins::MallardHelper::ApiExtras::albumReview({ albumId => ($npRec ? $npRec->{id} : undef), title => $album, artist => $artist }, shift) }, sub { $got{review} = shift; $finish->() });
		_deadline(25, sub { Plugins::MallardHelper::ApiArtistInfo::artistInfo($primary, shift) }, sub { $got{info} = shift; $finish->() });
		for my $i (0 .. $#credited) { _deadline(20, sub { Plugins::MallardHelper::ApiArtistInfo::artistBio($credited[$i], shift) }, sub { $bios[$i] = shift; $finish->() }) }
	});
}

1;
