package Plugins::MallardHelper::ApiExtras;

# AN ALBUM PAGE'S ABOUT, SERVED BY LYRION (bug-list item 70, Step 5): GET /mallard/api/album/extras?title=&artist= — a
# port of the server's route: the year the library holds for it, the review from the Music & Artist Information plugin
# (by its album id first, then its names; fifteen seconds; kept thirty days, a day when there is none), Pitchfork's score,
# Best New Music flag and link (Pitchfork.pm: never its text), what the share card carries (its review, its genre line;
# `genres`, the album's first four), and its record
# label as the Labels screen groups it (ApiLabels.pm).

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::AlbumGenres;
use Plugins::MallardHelper::ApiStreamingAlbum;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::ArtistInfo;
use Plugins::MallardHelper::MaiSource;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Pitchfork;
use Plugins::MallardHelper::Search;

use constant HIT => 30 * 24 * 60 * 60;
use constant MISS => 24 * 60 * 60;
use constant ATTRIBUTION => 'Music & Artist Information (LMS)';
my %kept;   # key → { at, v }
my %waiting;
my $n = 0;

sub routes { ('album/extras' => \&_route) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _s { my $v = shift; Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' }
sub _norm { Plugins::MallardHelper::Search::normalize(shift) // '' }

# The plugin's review of an album ({ albumId, title, artist }): { text, attribution, origin, originUrl }, or undef, to [cb].
sub albumReview {
	my ($a, $cb) = @_;
	return $cb->(undef) unless length $a->{title};
	my $key = _norm($a->{artist}) . '||' . _norm($a->{title});
	my $hit = $kept{$key};
	return $cb->($hit->{v}) if $hit && time() - $hit->{at} <= ($hit->{v} ? HIT : MISS);
	return push @{ $waiting{$key} }, $cb if $waiting{$key};
	$waiting{$key} = [$cb];
	my $done = sub { my $v = shift; $kept{$key} = { at => time(), v => $v }; $_->($v) for @{ delete $waiting{$key} || [] } };
	Plugins::MallardHelper::ApiArtistInfo::available(sub {
		return $done->(undef) unless shift;
		# its album id first (the plugin then uses what Lyrion stores for the files), its names after
		# html:1, as Material asks: only its web answer says where the words are from (item 200, MaiSource.pm)
		my @cmds = ((defined $a->{albumId} && length $a->{albumId} ? (['musicartistinfo', 'albumreview', "album_id:$a->{albumId}", 'html:1']) : ()),
			['musicartistinfo', 'albumreview', "album:$a->{title}", (length $a->{artist} ? ("artist:$a->{artist}") : ()), 'html:1']);
		my $next; $next = sub {
			my $cmd = shift @cmds or do { undef $next; return $done->(undef) };
			Plugins::MallardHelper::Ask::ask(undef, $cmd, sub {
				my $got = Plugins::MallardHelper::MaiSource::maiRead(shift, 'albumreview');
				return $next->() unless $got;
				undef $next; $done->({ text => $got->{text}, attribution => ATTRIBUTION, origin => $got->{origin}, originUrl => $got->{originUrl} });
			});
		};
		$next->();
	});
}

sub _deadline {
	my ($secs, $look, $cb) = @_;
	my ($answered, $key) = (0, 'mallard-extras-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $cb->(@_) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + $secs, \&_late, sub { $once->(undef) });
	$look->($once);
}
sub _late { my (undef, $fail) = @_; $fail->() }

sub _route {
	my ($q, $done) = @_;
	my ($title, $artist) = (_s(_q($q->{title})), _s(_q($q->{artist})));
	return $done->(400, { error => 'title query parameter required' }) unless length $title;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		# the library's year: the title the same, the artist (when given) within its artist line
		my ($nt, $na) = (_norm($title), _norm($artist));
		# the library's records by their title, through the index's own table (each album's normalised title was worked
		# out again for the whole library on every album page)
		my ($rec) = grep { !length $na || index($_->{nArtist} // _norm($_->{subtitle}), $na) >= 0 } @{ $ix ? (Plugins::MallardHelper::Search::byNTitle($ix->{records})->{$nt} || []) : [] };
		my $year = $rec && defined $rec->{year} ? 0 + $rec->{year} : undef;
		my (%got, $left);
		# a streamed album the library hasn't: its release date from Qobuz, as its album page has it (item 141)
		my $streamed = !$rec;
		$left = $streamed ? 3 : 2;
		my $both = sub {
			return if --$left;
			my ($pf, $review) = @got{qw(pf review)};
			my $label = Plugins::MallardHelper::ApiLabels::shownLabel($title, $artist);   # the album's label as the Labels screen groups it
			my $album = defined $label || defined $year || $pf || $review ? {
				description => ($review ? $review->{text} : undef), descriptionSource => ($review ? $review->{attribution} : undef),
				descriptionOrigin => ($review ? $review->{origin} : undef), descriptionOriginUrl => ($review ? $review->{originUrl} : undef),
				year => $year, label => $label, url => ($pf ? $pf->{url} : undef), source => ($pf ? 'Pitchfork' : undef),
				score => ($pf ? $pf->{score} : undef), isBestNewMusic => ($pf ? $pf->{isBestNewMusic} : \0) } : undef;
			my $svc = $got{service};
			$year //= 0 + $svc->{year} if $svc && $svc->{year};
			$done->(200, { year => $year, release_date => ($rec && $rec->{released}) || ($svc && $svc->{released}) || undef, album => $album, artist => undef,
				genres => [ grep { defined } (@{ $rec ? Plugins::MallardHelper::AlbumGenres::genresOf($rec) : [] })[0 .. 3] ], source => ($rec && $rec->{source}) || undef,
				card => Plugins::MallardHelper::ApiSettings::card() });   # the card's genre line (item 199), its cover's mark (201)
		};
		Plugins::MallardHelper::Pitchfork::lookup($title, $artist, sub { $got{pf} = shift; $both->() });
		_deadline(8, sub { Plugins::MallardHelper::ApiStreamingAlbum::byNames($title, $artist, shift) }, sub { $got{service} = shift; $both->() }) if $streamed;
		_deadline(15, sub { albumReview({ albumId => ($rec ? $rec->{id} : undef), title => $title, artist => $artist }, shift) }, sub { $got{review} = shift; $both->() });
	});
}

1;
