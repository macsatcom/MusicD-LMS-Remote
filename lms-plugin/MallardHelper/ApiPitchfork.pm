package Plugins::MallardHelper::ApiPitchfork;

# PITCHFORK'S LISTINGS AND THE OUTSIDE SEARCH, SERVED BY LYRION (bug-list item 70, Step 5) — the server's routes:
#   GET /mallard/api/pitchfork/reviews?type=latest|best   { type, items } — a tab, kept six hours (never an empty one)
#   GET /mallard/api/search/external?q=[&qobuz=0]          { query, pitchfork, qobuz } — six of each, ten seconds each
# The listing pages (and the RSS feed for Latest) are read through Pitchfork.pm's one-a-second gate and PitchforkList.pm;
# the Qobuz half is the Qobuz plugin's own search (ApiQobuz.pm), asked only while Qobuz is usable (ApiServices.pm), each
# album a token for qobuz/play. COMPLIANCE (UK law): score, Best New Music flag, cover and link only — no review text.

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::ApiQobuz;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Pitchfork;
use Plugins::MallardHelper::PitchforkList;
use Plugins::MallardHelper::Web;

use constant KEEP => 6 * 60 * 60;
use constant LIMIT => 6;
use constant DEADLINE => 10;
our $BASE = $ENV{MDR_PF_BASE} || 'https://pitchfork.com';
my %PATH = (latest => '/reviews/albums/', best => '/reviews/best/albums/');
my (%kept, %waiting);   # type → { at, items }; type → [callbacks] while it is read
my $n = 0;

sub routes { ('pitchfork/reviews' => \&_reviews, 'search/external' => \&_external) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

sub _text {
	my ($path, $cb) = @_;
	Plugins::MallardHelper::Pitchfork::slot(sub { Plugins::MallardHelper::Web::getText("$BASE$path",
		{ 'User-Agent' => Plugins::MallardHelper::Pitchfork::UA(), 'Accept-Language' => 'en-US,en;q=0.9' }, 15, $cb) });
}

# One tab built, to [cb]: (items) or (undef, error) — Latest from the feed when its listing fails or is empty.
sub _build {
	my ($type, $cb) = @_;
	_text($PATH{$type}, sub {
		my ($html, $error) = @_;
		my $items = defined $html ? Plugins::MallardHelper::PitchforkList::fromListing(Plugins::MallardHelper::PitchforkList::listingItems($html)) : [];
		return $cb->(defined $html ? $items : undef, $error) if $type eq 'best' || @$items;
		_text('/feed/feed-album-reviews/rss', sub {
			my $xml = shift;
			my $out = defined $xml ? Plugins::MallardHelper::PitchforkList::fromRss(Plugins::MallardHelper::PitchforkList::parseRss($xml)) : [];
			return $cb->(undef, $error) if !@$out && defined $error;
			$cb->($out);
		});
	});
}

# A tab ("latest" | "best"), to [cb]: (items) or (undef, error); kept six hours, one read at a time.
sub reviews {
	my ($type, $cb) = @_;
	my $hit = $kept{$type};
	return $cb->($hit->{items}) if $hit && time() - $hit->{at} < KEEP;
	push @{ $waiting{$type} }, $cb;
	return if @{ $waiting{$type} } > 1;
	_build($type, sub {
		my ($items, $error) = @_;
		$kept{$type} = { at => time(), items => $items } if $items && @$items;
		$_->($items, $error) for @{ delete $waiting{$type} || [] };
	});
}

sub _reviews {
	my ($q, $done) = @_;
	my $type = (_q($q->{type}) // '') eq 'best' ? 'best' : 'latest';
	reviews($type, sub { my ($items, $error) = @_; $items ? $done->(200, { type => $type, items => $items }) : $done->(500, { error => $error // 'no answer' }) });
}

# [look] (to its callback) answered within [secs], else [fallback].
sub _deadline {
	my ($secs, $fallback, $look, $cb) = @_;
	my ($answered, $key) = (0, 'mallard-ext-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $cb->(@_) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + $secs, \&_late, sub { $once->($fallback) });
	$look->($once);
}
sub _late { my (undef, $fail) = @_; $fail->() }

sub _player { my ($c) = grep { $_ } Slim::Player::Client::clients(); $c }

sub _external {
	my ($q, $done) = @_;
	my $raw = _q($q->{q});
	my $term = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($raw) ? Plugins::MallardHelper::JS::str($raw) : '');
	return $done->(200, { query => $term, pitchfork => [], qobuz => [] }) unless length $term;
	my $client = _player();
	my $withQobuz = sub {
		my $cb = shift;
		return $cb->(0) if (_q($q->{qobuz}) // '') eq '0' || !$client;   # qobuz=0: the apps' own searches have it
		Plugins::MallardHelper::ApiServices::services(0, sub { my ($s) = grep { $_->{tag} eq 'qobuz' } @{ shift() || [] }; $cb->($s && Plugins::MallardHelper::JS::truthy($s->{usable}) ? 1 : 0) });
	};
	$withQobuz->(sub {
		my $qobuzOk = shift;
		my (%got, $left);
		$left = 2;
		my $both = sub { return if --$left; $done->(200, { query => $term, pitchfork => $got{pf} || [], qobuz => $got{qb} || [] }) };
		_deadline(DEADLINE, [], sub {
			my $cb = shift;
			return $cb->([]) unless length Plugins::MallardHelper::Pitchfork::normalize($term);
			my %tab;
			my $two = 2;
			for my $type (qw(latest best)) {
				reviews($type, sub { $tab{$type} = shift || []; return if --$two; $cb->(Plugins::MallardHelper::PitchforkList::matchReviews($tab{latest}, $tab{best}, $term, LIMIT)) });
			}
		}, sub { $got{pf} = shift; $both->() });
		_deadline(DEADLINE, [], sub {
			my $cb = shift;
			return $cb->([]) unless $qobuzOk;
			Plugins::MallardHelper::ApiQobuz::searchAlbums($client, $term, LIMIT, sub {
				$cb->([ map { +{ token => Plugins::MallardHelper::ApiQobuz::put($_->{play}, $_->{add}, $_->{favItemId}), title => $_->{title} // '', subtitle => $_->{artist} // '',
					source => 'qobuz', image_key => Plugins::MallardHelper::ApiQobuz::imageKey($_->{image}), can_queue => ($_->{add} ? \1 : \0),
					can_favorite => (defined $_->{favItemId} ? \1 : \0), fav_key => (Plugins::MallardHelper::JS::truthy($_->{favItemId}) ? $_->{favItemId} : undef) } } @{ shift() || [] } ]);
			});
		}, sub { $got{qb} = shift; $both->() });
	});
}

1;
