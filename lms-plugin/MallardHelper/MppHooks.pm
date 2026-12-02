package Plugins::MallardHelper::MppHooks;

# THE MPP'S PER-PLUGIN HOOKS GATHERED, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/mpphooks.js — which library
# album a plugin's row is (Listen Later, Listening History, Pitchfork Reviews, ListenBrainz Fresh Releases, then any
# streaming service's album by its favourites url or its names), and a plugin's own reshaping of a browse.

use strict;
use Plugins::MallardHelper::AppAlbums;
use Plugins::MallardHelper::MppLater;
use Plugins::MallardHelper::MppReviews;

# [records]: the index's records (a sub); [byName]: findRecordByName(title, artist). { albumFor, reshape }.
sub hooks {
	my ($records, $byName) = @_;
	my @finders = (Plugins::MallardHelper::MppLater::llAlbumFinder($records, $byName), Plugins::MallardHelper::MppLater::lhAlbumFinder($records, $byName),
		Plugins::MallardHelper::MppReviews::pfAlbumFinder($records, $byName), Plugins::MallardHelper::MppReviews::lbfAlbumFinder($records, $byName),
		Plugins::MallardHelper::AppAlbums::serviceAlbumFinder($records, $byName));
	return {
		albumFor => sub { my ($tag, $item) = @_; for my $f (@finders) { my $r = $f->($tag, $item); return $r if $r } return undef },
		reshape => \&reshape,
	};
}

sub reshape {
	my ($tag, $act, $start, $count) = @_;
	return _withCovers(Plugins::MallardHelper::MppLater::folders($tag, $act)) || Plugins::MallardHelper::MppLater::lists($tag, $act, $start, $count)
		|| Plugins::MallardHelper::MppReviews::pfPages($tag, $act, $start, $count) || _withMore(Plugins::MallardHelper::MppReviews::lbfPages($tag, $act, $start, $count));
}

# Listen Later's folders look for the covers of albums saved with none (item 124; lib/mpphooks.js withCovers).
sub _withCovers { my $h = shift; return undef unless $h; return { %$h, more => \&Plugins::MallardHelper::MppLater::llCoversMore } }

# LBF's pages look for Created for You's playlist covers after they are read (item 75; lib/mpphooks.js withMore).
sub _withMore { my $h = shift; return undef unless $h; return { %$h, more => \&Plugins::MallardHelper::MppReviews::lbfMore };
}

# For the parity test: a hook's send/start/count and its answer redrawn, and which record each row is (by offset).
sub _reshape {
	my ($tag, $act, $start, $count, $r) = @_;
	my $h = reshape($tag, $act, $start, $count) or return undef;
	return { send => $h->{send}, start => $h->{start}, count => $h->{count}, after => $h->{after}->($r) };
}
sub _albumFor {
	my ($records, $tag, $items) = @_;
	require Plugins::MallardHelper::Browse;
	my $ix = Plugins::MallardHelper::Browse::_index($records);
	my $h = hooks(sub { $records }, sub { Plugins::MallardHelper::Browse::findAlbumByName($ix, @_) });
	return [ map { my $r = $h->{albumFor}->($tag, $_); $r ? 0 + $r->{offset} : undef } @$items ];
}

1;
