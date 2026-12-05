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
#   digest($ids, $tracksOf) / digestOf($tracks)     what a view's rows are (its tracks), as one string
#   changes($plan, $mine, $held, $tracksOf)         what has to be done to Lyrion's views to match the plan
# The rest is Lyrion's side: the look every minute, and THE WORK IN SMALL STEPS (item 223: 4,142 tags, all registered and
# rebuilt in one go, froze a Lyrion for 65 s at every start; Lyrion is one thread, and while it fills a view it serves
# only the players' streams). lms-plugin/test/lyrionviews.t holds all of it, on stand-ins.

use strict;
use Time::HiRes ();
use Digest::MD5 ();
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Nested;

use constant LOOK => 60;           # seconds between looks at whether the tags, bookmarks or library moved
use constant BUSY => 300;          # Lyrion scanning: looked at again this much later
use constant STEP => 0.2;          # seconds between steps of the work, for Lyrion to serve everything else
use constant SLICE => 0.05;        # seconds of work a step does at most (one view is Lyrion's to fill: it may take longer)
use constant WAIT => 600;          # after a scan, seconds the views wait at most for the index built from it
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
		push @out, { id => safeId('mallard-tag:' . $f), name => 'Tag: ' . $spelled{$f}, ids => $ids } if @$ids;
	}
	for my $b (@{ $bookmarks || [] }) {
		next unless ref $b eq 'HASH' && defined $b->{id} && defined $b->{name} && focused($b->{view});
		my $ids = _ids($index, $viewOf->($b->{view}) || []);
		push @out, { id => safeId('mallard-bookmark:' . $b->{id}), name => 'Bookmark: ' . $b->{name}, ids => $ids } if @$ids;
	}
	return \@out;
}

# A view's id as Lyrion can take it: Lyrion keys a view by md5_hex(id), which DIES on a character past 255 (a Cyrillic
# tag never became a view): such an id goes as its UTF-8 bytes. Any other id is as it was.
sub safeId { my $id = shift; utf8::encode($id) if $id =~ /[^\x00-\xff]/; return $id }

# What a view's rows are: its tracks, in number order, as one md5 ('' none).
sub digestOf { my @t = sort { $a <=> $b } @{ shift || [] }; return @t ? Digest::MD5::md5_hex(join ',', @t) : '' }
sub digest { my ($ids, $tracksOf) = @_; digestOf([ map { @{ $tracksOf->{$_} || [] } } @{ $ids || [] } ]) }

# What has to be done to bring Lyrion's views to [plan]. [mine] { id => { ids, rows, name } }: the views this run of
# Lyrion was given (ids its albums, rows their tracks' digest); [held] { id => digest }: the rows Lyrion's table already
# holds for a planned view this run hasn't been given (its rows outlive a restart; '' none); [tracksOf] { album id =>
# [track ids] } as Lyrion's tracks are now. Each action: [unregister, id] (first), then [register, e, rows, rebuild] or
# [change, e, rows, rebuild]. Only a view whose TRACKS differ is filled again: a restart, a scan that moved nothing, or a
# tag renamed (its name alone) rebuilds nothing; one Lyrion holds no rows for is filled by Lyrion as it is registered.
sub changes {
	my ($plan, $mine, $held, $tracksOf) = @_;
	my %want = map { ($_->{id} => 1) } @$plan;
	my @out = map { [ unregister => $_ ] } sort grep { !$want{$_} } keys %{ $mine || {} };
	for my $e (@$plan) {
		my ($rows, $ids, $m) = (digest($e->{ids}, $tracksOf), join(',', @{ $e->{ids} }), $mine->{ $e->{id} });
		if (!$m) { my $h = $held->{ $e->{id} } // ''; push @out, [ register => $e, $rows, ($h ne '' && $h ne $rows) ? 1 : 0 ] }
		elsif ($m->{rows} ne $rows || $m->{ids} ne $ids) { push @out, [ change => $e, $rows, 1 ] }
		elsif ($m->{name} ne $e->{name}) { push @out, [ change => $e, $rows, 0 ] }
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
my ($log, $lastKey, $rescanAt, $working, $began) = (undef, '', 0, 0, 0);
my (%mine, %kept, @jobs, %stats);   # %kept: our views whose rows Lyrion's table may hold (<cachedir>/mallard-views.json:
                                    # Lyrion forgets at a restart which views it was given, never their rows)
sub _VL { 'Slim::Music::VirtualLibraries' }
sub realId { substr(Digest::MD5::md5_hex(shift), 0, 8) }   # Lyrion's own short id for a view (VirtualLibraries)
sub _dbh { eval { Slim::Schema->dbh } }

# { album id => [track ids] } as Lyrion's tracks are now, for [ids] (numbers).
sub _tracksOf {
	my $ids = shift;
	my (%out, %seen);
	my $dbh = _dbh() or return \%out;
	my @all = grep { /^\d+$/ && !$seen{$_}++ } @$ids;
	while (my @part = splice(@all, 0, 500)) {
		my $rows = eval { $dbh->selectall_arrayref('SELECT album, id FROM tracks WHERE album IN (' . join(',', @part) . ')') } || [];
		push @{ $out{ $_->[0] } }, 0 + $_->[1] for @$rows;
	}
	return \%out;
}
# { id => digest } of the rows Lyrion's table holds for each of [ids] ('' none).
sub _held {
	my $ids = shift;
	my %by = map { (realId($_) => $_) } @$ids;
	my $dbh = _dbh() or return {};
	my (%t, @r);
	@r = keys %by;
	while (my @part = splice(@r, 0, 500)) {
		my $rows = eval { $dbh->selectall_arrayref('SELECT library, track FROM library_track WHERE library IN ('
			. join(',', ('?') x @part) . ')', undef, @part) } || [];
		push @{ $t{ $_->[0] } }, 0 + $_->[1] for @$rows;
	}
	return { map { ($by{$_} => digestOf($t{$_})) } keys %by };
}
# A view of ours Lyrion was given before a restart and isn't wanted now: its rows, as Lyrion's unregister and rebuild make them.
sub _drop {
	my $r = realId(shift);
	my $dbh = _dbh() or return;
	eval { $dbh->do("DELETE FROM $_ WHERE library = ?", undef, $r) } for qw(library_track library_album library_contributor library_genre);
}

sub _file { my $d = eval { Slim::Utils::Prefs::preferences('server')->get('cachedir') }; defined $d && -d $d ? "$d/mallard-views.json" : undef }
sub _load {
	my $f = _file() or return;
	open(my $fh, '<', $f) or return;
	local $/; my $j = eval { JSON::XS->new->decode(scalar <$fh>) }; close $fh;
	%kept = map { ($_ => 1) } grep { defined && !ref } @{ ref $j eq 'HASH' && ref $j->{ids} eq 'ARRAY' ? $j->{ids} : [] };
}
sub _save {
	my $f = _file() or return;
	open(my $fh, '>', "$f.tmp") or return;
	print $fh JSON::XS->new->encode({ ids => [ sort keys %kept ] }); close $fh; rename "$f.tmp", $f;
}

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

# What Lyrion's views should be, and the work to get there, queued: done a few views a step (_step). 1 when looked at.
sub sync {
	my $ix = shift || Plugins::MallardHelper::Index::current() or return 0;
	return 0 if $working;
	my ($tagDoc) = Plugins::MallardHelper::ApiTags::view();
	my ($bmDoc) = Plugins::MallardHelper::Store::view('bookmarks');
	my $n = 0;
	my $plan = plan($ix, $tagDoc->{albums},
		Plugins::MallardHelper::Bookmarks::rowsOf($bmDoc, sub { 'new' . ++$n }, int(time() * 1000)), _viewOf($ix));
	my $tracksOf = _tracksOf([ map { @{ $_->{ids} } } @$plan ]);
	my @fresh = map { $_->{id} } grep { !$mine{ $_->{id} } } @$plan;
	my %want = map { ($_->{id} => 1) } @$plan;
	@jobs = map { [ drop => $_ ] } sort grep { !$want{$_} && !$mine{$_} } keys %kept;   # left from before a restart
	push @jobs, @{ changes($plan, \%mine, @fresh ? _held(\@fresh) : {}, $tracksOf) };
	return 1 unless @jobs;
	%stats = (views => 0 + @$plan, made => 0, changed => 0, built => 0, gone => 0);
	($working, $began) = (1, Time::HiRes::time());
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.01, \&_step);
	return 1;
}

# One step of the work: views for SLICE seconds at most, then Lyrion's turn. Never inside Lyrion's own work (Nested),
# and given up while Lyrion scans (done again after it).
sub _step {
	Slim::Utils::Timers::killTimers(undef, \&_step);
	return unless $working;
	return if Plugins::MallardHelper::Nested::later(\&_step);
	if (eval { Slim::Music::Import->stillScanning }) { @jobs = (); $lastKey = ''; return _done() }
	my $t0 = Time::HiRes::time();
	while (my $j = shift @jobs) {
		eval { _run($j) };
		$log->warn("mallard library views: $@") if $@ && $log;
		last if Time::HiRes::time() - $t0 > SLICE;
	}
	return _done() unless @jobs;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + STEP, \&_step);
}

sub _run {
	my ($what, $e, $rows, $build) = @{ shift() };
	if ($what eq 'drop') { _drop($e); delete $kept{$e}; $stats{gone}++; return }
	if ($what eq 'unregister') { _VL()->unregisterLibrary($e); delete $mine{$e}; delete $kept{$e}; $stats{gone}++; return }   # players on it: the whole library
	my $sql = sql($e->{ids});
	my $lib = $what eq 'change' ? _VL()->getLibrary(_VL()->getRealId($e->{id}) // '') : undef;
	if ($lib) { @$lib{qw(sql name)} = ($sql, $e->{name}); $stats{changed}++ }   # changed where it is: never taken away and given again
	else { _VL()->registerLibrary({ id => $e->{id}, name => $e->{name}, sql => $sql }); $kept{ $e->{id} } = 1; $stats{made}++ }
	if ($build) { _VL()->rebuild($e->{id}); $stats{built}++ }
	$mine{ $e->{id} } = { ids => join(',', @{ $e->{ids} }), rows => $rows, name => $e->{name} };
}

sub _done {
	$working = 0;
	# Lyrion keeps its pages' album counts until a scan (Queries' cache): cleared as Lyrion clears it when a setting
	# changes what its pages show, or a view would say its old count
	eval { Slim::Control::Queries->wipeCaches } if $stats{made} || $stats{changed} || $stats{gone};
	_save();
	my $took = Time::HiRes::time() - $began;
	my $what = "$stats{made} made, $stats{changed} changed, $stats{built} filled again, $stats{gone} taken away";
	Plugins::MallardHelper::Perf::job('Library views for tags and bookmarks', $took, $what);
	$log->info("mallard library views: $stats{views} ($what, in steps over " . sprintf('%.1f', $took) . ' s)') if $log;
	%stats = ();
}

sub _look {
	Slim::Utils::Timers::killTimers(undef, \&_look);
	return if Plugins::MallardHelper::Nested::later(\&_look, 5);
	my $next = LOOK;
	if ($working) { }   # the work under way: looked at again after it
	elsif (eval { Slim::Music::Import->stillScanning }) { $next = BUSY }
	else {
		# the index as it is now: built when nothing has asked for it yet (no app open since Lyrion started), or again
		# when Lyrion's library moved under it
		eval { Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift or return;
			return if $working || Plugins::MallardHelper::Nested::nested();   # answered inside Lyrion's own work: the next look
			# after a scan, the index built from it (until then the tracks it names may be gone)
			if ($rescanAt) {
				return if ($ix->{builtAt} || 0) < $rescanAt * 1000 && time() - $rescanAt < WAIT;
				($rescanAt, $lastKey) = (0, '');
			}
			my $key = _key($ix);
			return if $key eq $lastKey;
			$lastKey = $key if eval { sync($ix) };
			$log->warn("mallard library views: $@") if $@ && $log;
		}) };
	}
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + $next, \&_look);
}

sub init {
	$log = shift;
	require JSON::XS;
	_load();
	# a scan done: each view's tracks looked at again once the index is built from it (only those that moved are filled)
	Slim::Control::Request::subscribe(sub { $rescanAt = time() }, [['rescan'], ['done']]);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, \&_look);
}

1;
