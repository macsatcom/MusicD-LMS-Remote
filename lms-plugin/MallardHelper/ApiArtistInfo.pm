package Plugins::MallardHelper::ApiArtistInfo;

# AN ARTIST'S PAGE, SERVED BY LYRION (bug-list item 70, Step 5): GET /mallard/api/artist-info?artist= — a port of the
# server's route and lib/albuminfo.js artistInfo/artistBio: photos and the biography from the Music & Artist Information
# plugin (asked only while Lyrion says it has it: `can musicartistinfo biography ?`, kept ten minutes), band members from
# MusicBrainz (its "member of band" relations, through the one rate gate). Each kept as the server keeps it — what was
# found for thirty days, nothing found for a day — with one lookup at a time per artist. The photos and members get
# twenty-five seconds, the biography twenty, as the server's. The text work is ArtistInfo.pm's (held by the parity test).

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::ArtistInfo;
use Plugins::MallardHelper::MaiSource;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::MusicBrainz;
use Plugins::MallardHelper::Search;

use constant HIT => 30 * 24 * 60 * 60;
use constant MISS => 24 * 60 * 60;
use constant CAN => 10 * 60;
use constant ATTRIBUTION => 'Music & Artist Information (LMS)';
my %kept = (artists => {}, bios => {});   # kind → key → { at, v }
my %waiting;   # "kind|key" → [cb…]
my ($canAt, $canVal) = (0, 0);
my $n = 0;

sub routes { ('artist-info' => \&_route) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

# Whether Lyrion has the Music & Artist Information plugin, to [cb] (asked ten minutes at a time).
sub available {
	my $cb = shift;
	return $cb->($canVal) if time() - $canAt < CAN;
	Plugins::MallardHelper::Ask::ask(undef, ['can', 'musicartistinfo', 'biography', '?'], sub {
		my $r = shift;
		$canVal = $r && defined $r->{_can} && "$r->{_can}" eq '1' ? 1 : 0;
		$canAt = time();
		$cb->($canVal);
	});
}

# [kind]'s value for [key], kept or looked up once ([look]->(done)) however many ask, to [cb].
sub _kept {
	my ($kind, $key, $look, $cb) = @_;
	my $hit = $kept{$kind}{$key};
	return $cb->($hit->{v}) if $hit && time() - $hit->{at} <= ($hit->{v} ? HIT : MISS);
	my $w = "$kind|$key";
	return push @{ $waiting{$w} }, $cb if $waiting{$w};
	$waiting{$w} = [$cb];
	$look->(sub {
		my $v = shift;
		$kept{$kind}{$key} = { at => time(), v => $v };
		$_->($v) for @{ delete $waiting{$w} || [] };
	});
}

sub _key { my $name = shift; my $k = Plugins::MallardHelper::Search::artistKey($name); defined $k && length $k ? $k : Plugins::MallardHelper::Search::normalize($name) // '' }

# The plugin's photos of [name] (artistphotos, else artistphoto), to [cb]: a list.
sub _photos {
	my ($name, $cb) = @_;
	available(sub {
		return $cb->([]) unless shift;
		my @cmds = (['musicartistinfo', 'artistphotos', "artist:$name"], ['musicartistinfo', 'artistphoto', "artist:$name"]);
		my $next; $next = sub {
			my $cmd = shift @cmds or do { undef $next; return $cb->([]) };
			Plugins::MallardHelper::Ask::ask(undef, $cmd, sub {
				my $urls = Plugins::MallardHelper::ArtistInfo::maiPhotoUrls(shift);
				return $next->() unless @$urls;
				undef $next; $cb->($urls);
			});
		};
		$next->();
	});
}

# [name]'s band members from MusicBrainz, to [cb]: { members, memberOf } (empty when it can't say).
sub _members {
	my ($name, $cb) = @_;
	my $empty = { members => [], memberOf => [] };
	my $q = Plugins::MallardHelper::JS::encodeURIComponent(Plugins::MallardHelper::MusicBrainz::quote($name));
	Plugins::MallardHelper::MusicBrainz::get("$Plugins::MallardHelper::MusicBrainz::ARTIST_BASE/?query=artist:%22$q%22&fmt=json&limit=3", sub {
		my $hit = Plugins::MallardHelper::ArtistInfo::memberHit(shift);
		return $cb->($empty) unless $hit && Plugins::MallardHelper::JS::truthy($hit->{id});
		my $id = Plugins::MallardHelper::JS::encodeURIComponent($hit->{id});
		Plugins::MallardHelper::MusicBrainz::get("$Plugins::MallardHelper::MusicBrainz::ARTIST_BASE/$id?inc=artist-rels&fmt=json", sub {
			my $full = shift;
			$cb->($full ? Plugins::MallardHelper::ArtistInfo::membersOf($full) : $empty);
		});
	});
}

# { name, photo, photos, members, memberOf } of [name], or undef when nothing was found, to [cb].
sub artistInfo {
	my ($name, $cb) = @_;
	_kept('artists', _key($name), sub {
		my $done = shift;
		my (%got, $left);
		$left = 2;
		my $both = sub {
			return if --$left;
			my @photos = @{ $got{photos} }; splice @photos, 4 if @photos > 4;
			my @members = @{ $got{mb}{members} }; splice @members, 12 if @members > 12;
			my @memberOf = @{ $got{mb}{memberOf} }; splice @memberOf, 6 if @memberOf > 6;
			$done->(@photos || @members || @memberOf ? { name => $name, photo => $photos[0], photos => \@photos, members => \@members, memberOf => \@memberOf } : undef);
		};
		_photos($name, sub { $got{photos} = shift; $both->() });
		_members($name, sub { $got{mb} = shift; $both->() });
	}, $cb);
}

# { name, text, attribution, origin, originUrl } of [name], or undef, to [cb].
sub artistBio {
	my ($name, $cb) = @_;
	_kept('bios', _key($name), sub {
		my $done = shift;
		available(sub {
			return $done->(undef) unless shift;
			Plugins::MallardHelper::Ask::ask(undef, ['musicartistinfo', 'biography', "artist:$name", 'html:1'], sub {   # html:1: its source (item 200)
				my $got = Plugins::MallardHelper::MaiSource::maiRead(shift, 'biography');
				$done->($got ? { name => $name, text => $got->{text}, attribution => ATTRIBUTION, origin => $got->{origin}, originUrl => $got->{originUrl} } : undef);
			});
		});
	}, $cb);
}

# [look]->(cb) answered within [secs] seconds, else undef, to [cb] (once).
sub _deadline {
	my ($secs, $look, $cb) = @_;
	my ($answered, $key) = (0, 'mallard-artistinfo-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $cb->(@_) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + $secs, \&_late, sub { $once->(undef) });
	$look->($once);
}
sub _late { my (undef, $fail) = @_; $fail->() }

sub _route {
	my ($q, $done) = @_;
	my $artist = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy(_q($q->{artist})) ? Plugins::MallardHelper::JS::str(_q($q->{artist})) : '');
	return $done->(400, { error => 'artist required' }) unless length $artist;
	my (%got, $left);
	$left = 2;
	my $both = sub {
		return if --$left;
		my ($info, $bio) = @got{qw(info bio)};
		$done->(200, { artist => $artist, photo => ($info ? $info->{photo} : undef), photos => ($info ? $info->{photos} : []),
			bio => ($bio ? { text => $bio->{text}, attribution => $bio->{attribution}, origin => $bio->{origin}, originUrl => $bio->{originUrl} } : undef),
			members => ($info ? $info->{members} : []), memberOf => ($info ? $info->{memberOf} : []) });
	};
	_deadline(25, sub { artistInfo($artist, shift) }, sub { $got{info} = shift; $both->() });
	_deadline(20, sub { artistBio($artist, shift) }, sub { $got{bio} = shift; $both->() });
}

1;
