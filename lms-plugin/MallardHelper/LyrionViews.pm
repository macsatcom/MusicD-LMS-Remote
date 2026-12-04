package Plugins::MallardHelper::LyrionViews;

# TAGS AND BOOKMARKS IN LYRION ITSELF (owner, 3 Dec, bug-list item 154: "Tags and bookmarks are currently only for
# Mallard … sync back to LMS"; chosen: as Lyrion's own LIBRARY VIEWS, brought up to date a minute after a change and
# after every scan). Lyrion has no tags or bookmarks; it has library views (Slim::Music::VirtualLibraries), which
# Material, Lyrion's own web page and Squeezebox players can switch to, and in which Artists, Albums and Genres show
# only that view's albums. So each tag is a view "Tag: <name>" holding its albums' tracks (every copy of each, every
# disc of a merged set), and each bookmark with a Focus is a view "Bookmark: <name>" holding what its Focus matches (a
# view has no order, so its sort is not carried; one with no Focus is the whole library, and is left out). One way:
# Mallard is where they are made and changed; Lyrion's copy is put back to match. Nothing is written to Lyrion's own
# tables but its library views', and nothing to the music files.
#   plan($index, $tagRows, $bookmarks, $viewOf)   pure: [{ id, name, ids => [Lyrion album ids] }], in a stable order
#   sql($ids)                                      the statement Lyrion fills a view with
# The rest (sync, the look every minute) is Lyrion's side. lms-plugin/test/lyrionviews.t holds plan and sql.

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::Favourites;

use constant LOOK => 60;           # seconds between looks at whether the tags, bookmarks or library moved
use constant BUSY => 300;          # Lyrion scanning: looked at again this much later
our @FACETS = qw(genre tag source decade year label type format rate bits chan letter added);

# The Lyrion album ids a record stands for: a merged set, every part.
sub idsOf {
	my $r = shift;
	my @ids = ref $r->{partIds} eq 'ARRAY' && @{ $r->{partIds} } ? @{ $r->{partIds} } : ($r->{id});
	return grep { defined $_ && !ref $_ && "$_" =~ /^\d+$/ } @ids;
}

# [mains] with every copy of each (the versions grouped under them), as Lyrion album ids, each once, in number order.
sub _ids {
	my ($index, $mains) = @_;
	my %main = map { ($_->{offset} => 1) } grep { defined $_->{offset} } @$mains;
	my %seen;
	my @ids = grep { !$seen{$_}++ } map { idsOf($_) }
		grep { defined $_->{offset} && ($main{ $_->{offset} } || (defined $_->{versionOf} && $main{ $_->{versionOf} })) } @{ $index->{records} || [] };
	return [ sort { $a <=> $b } map { 0 + $_ } @ids ];
}

# Whether a bookmark's view narrows the library at all (any Focus value, or the listening).
sub focused {
	my $v = shift;
	return 0 unless ref $v eq 'HASH';
	return 1 if defined $v->{played} && !ref $v->{played} && "$v->{played}" ne '' && "$v->{played}" ne 'any';
	for my $f (@FACETS) { my $x = $v->{$f}; return 1 if ref $x eq 'ARRAY' ? scalar(grep { defined && length } @$x) : (defined $x && !ref $x && length $x) }
	return 0;
}

# The views Lyrion should have. [tagRows] Tags::rowsOf's rows, [bookmarks] Bookmarks::rowsOf's, [viewOf] a bookmark's
# view → the main records it shows (Views::libraryView). A view with no album in the library is left out.
sub plan {
	my ($index, $tagRows, $bookmarks, $viewOf) = @_;
	my (%tagsOfKey, %spelled, @order);
	for my $r (@{ $tagRows || [] }) {
		for my $t (@{ $r->{tags} || [] }) {
			my $f = lc $t;
			push @{ $tagsOfKey{ $r->{key} } }, $f;
			next if exists $spelled{$f};
			$spelled{$f} = $t; push @order, $f;
		}
	}
	my %mains;
	for my $rec (@{ $index->{records} || [] }) {
		next if defined $rec->{versionOf};
		my $k = Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle});
		next unless defined $k && $tagsOfKey{$k};
		push @{ $mains{$_} }, $rec for @{ $tagsOfKey{$k} };
	}
	my @out;
	for my $f (sort { $spelled{$a} cmp $spelled{$b} } @order) {
		my $ids = _ids($index, $mains{$f} || []);
		push @out, { id => 'mallard-tag:' . $f, name => 'Tag: ' . $spelled{$f}, ids => $ids } if @$ids;
	}
	for my $b (@{ $bookmarks || [] }) {
		next unless ref $b eq 'HASH' && defined $b->{id} && defined $b->{name} && focused($b->{view});
		my $ids = _ids($index, $viewOf->($b->{view}) || []);
		push @out, { id => 'mallard-bookmark:' . $b->{id}, name => 'Bookmark: ' . $b->{name}, ids => $ids } if @$ids;
	}
	return \@out;
}

# What Lyrion runs to fill a view (its '%s' is the view's own id): every track of those albums.
sub sql {
	my $ids = shift;
	my @n = grep { /^\d+$/ } map { "$_" } @{ $ids || [] };
	return "INSERT OR IGNORE INTO library_track (library, track) SELECT '%s', tracks.id FROM tracks WHERE tracks.album IN ("
		. (@n ? join(',', @n) : 'NULL') . ')';
}

# ---- Lyrion ------------------------------------------------------------------------------------------------------------
my ($log, $lastKey, $force) = (undef, '', 1);   # the first sync rebuilds all
my %mine;                                       # our id → what it was registered with

sub _VL { 'Slim::Music::VirtualLibraries' }

# What the views are made of now: the two documents' revisions, the index built, and the day (a bookmark's "not played
# in 6 months" moves with time).
sub _key {
	my $ix = shift;
	my $t = Plugins::MallardHelper::ApiTags::revision();   # with the files' tags (item 157)
	my (undef, $b) = Plugins::MallardHelper::Store::view('bookmarks');
	return join '|', $t, ($b || 0), ($ix->{builtAt} || 0), int(time() / 86400);
}

sub _viewOf {
	my $ix = shift;
	my ($plays) = Plugins::MallardHelper::Store::view('plays');
	my $tagsFor = Plugins::MallardHelper::ApiTags::tagsFor();
	return sub {
		my $v = shift;
		my $q = { %$v, sort => 'album', dir => 'asc', prefix => '' };   # its albums; the order is not a view's
		return Plugins::MallardHelper::Views::libraryView($ix, $q, ref $plays eq 'ARRAY' ? $plays : [], time() * 1000,
			\&Plugins::MallardHelper::ApiLabels::labelName, $tagsFor);
	};
}

# Lyrion's views put back to match the plan: gone ones taken away, changed ones made again, the rest rebuilt only when
# [force] (the first look, or after a scan: Lyrion's album and track ids may have moved under the same statement).
sub sync {
	my $ix = shift || Plugins::MallardHelper::Index::current() or return 0;
	my ($tagDoc) = Plugins::MallardHelper::ApiTags::view();
	my ($bmDoc) = Plugins::MallardHelper::Store::view('bookmarks');
	my $n = 0;
	my $t0 = Time::HiRes::time();
	my $plan = plan($ix, $tagDoc->{albums},
		Plugins::MallardHelper::Bookmarks::rowsOf($bmDoc, sub { 'new' . ++$n }, int(time() * 1000)), _viewOf($ix));
	my %want = map { ($_->{id} => $_) } @$plan;
	my ($made, $built, $gone) = (0, 0, 0);
	for my $id (keys %mine) {
		next if $want{$id};
		eval { _VL()->unregisterLibrary($id) };   # a player using it goes back to the whole library
		delete $mine{$id}; $gone++;
	}
	for my $e (@$plan) {
		my $sig = $e->{name} . "\n" . join(',', @{ $e->{ids} });
		if (defined $mine{ $e->{id} } && $mine{ $e->{id} } eq $sig) {
			if ($force) { eval { _VL()->rebuild($e->{id}) }; $built++ }
			next;
		}
		my $had = defined $mine{ $e->{id} } || eval { _VL()->getRealId($e->{id}) };
		eval { _VL()->unregisterLibrary($e->{id}, 1) } if $had;   # its rows go; a player on it stays on it
		eval { _VL()->registerLibrary({ id => $e->{id}, name => $e->{name}, sql => sql($e->{ids}) }) };
		eval { _VL()->rebuild($e->{id}) } if $force && !$had;     # rows left from before Lyrion restarted
		$mine{ $e->{id} } = $sig; $made++;
	}
	# Lyrion keeps its pages' album counts until a scan (Queries' cache): cleared as Lyrion clears it when a setting
	# changes what its pages show, or a view would say its old count
	eval { Slim::Control::Queries->wipeCaches } if $made || $built || $gone;
	$force = 0;
	Plugins::MallardHelper::Perf::job('Library views for tags and bookmarks', Time::HiRes::time() - $t0, "$made made, $built rebuilt") if $made || $built;
	$log->info("mallard library views: " . (0 + @$plan) . " ($made made, $built rebuilt)") if $log && ($made || $built);
	return 1;
}

sub _look {
	Slim::Utils::Timers::killTimers(undef, \&_look);
	my $next = LOOK;
	if (eval { Slim::Music::Import->stillScanning }) { $next = BUSY }
	else {
		# the index as it is now: built when nothing has asked for it yet (no app open since Lyrion started), or again
		# when Lyrion's library moved under it
		eval { Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift or return;
			my $key = _key($ix);
			return unless $key ne $lastKey || $force;
			$lastKey = $key if eval { sync($ix) };
			$log->warn("mallard library views: $@") if $@ && $log;
		}) };
	}
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + $next, \&_look);
}

sub init {
	$log = shift;
	# a scan done: every view filled again once the index is built from it (its ids may have moved)
	Slim::Control::Request::subscribe(sub { $force = 1 }, [['rescan'], ['done']]);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, \&_look);
}

1;
