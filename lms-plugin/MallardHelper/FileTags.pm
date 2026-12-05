package Plugins::MallardHelper::FileTags;

# TAGS FROM THE FILES (owner, 3 Dec, bug-list item 157: "any track that contains a ROONTRACKTAG or ROONALBUMTAG file
# tag will automatically be tagged inside of Mallard at the album or track level … we need to adopt support for all
# tags"). Lyrion keeps no such fields, so the plugin reads them from the files with Lyrion's own tag reader
# (Slim::Formats->readTags, READ ONLY: nothing is ever written to a file or to Lyrion), and the album or track wears each
# value as a Mallard tag, marked as the file's: it can't be taken off in Mallard, and it follows the file at every scan.
# Which fields, at which level, is a setting (settings "fileTags", "fileTagsAlbum", "fileTagsTrack"):
#   album level   ROONALBUMTAG, STYLE                       (any track of the album carrying it tags the album)
#   track level   ROONTRACKTAG, MOOD, GROUPING, TAGS
# and any field of the owner's own added to either list. A value holding several is split at ";" (Roon's way).
# Pure:
#   names($v)                     a field list (array or "A, B; C") → upper-case names, each once
#   fieldsOf($settings)           { FIELD => 'album'|'track' } (a field in both lists is the album's)
#   valuesOf($tags, $field)       a file's values of [field] (any case), split at ";", tidied as tags are, each once
#   readOf($tags, $fields)        { album => [...], track => [...] } from one file's tags
#   fold($ix, $albumTags, $trackTags, $listOf)
#                                 the rows the files make, keyed as the tags document's: { albums => [...], tracks => [...] }
#                                 ([albumTags] { albumId => [names] }, [trackTags] { trackId => [names] }, [listOf]
#                                 a Lyrion album id → its tracks [{ id, title }] in Lyrion's order)
#   merge($doc, $file)            Tags::docOf's document with the files' rows laid in; each row the files touch carries
#                                 file => [names] (the spelling the document already uses for a name)
# Lyrion's side (the look, a few files at a time, kept in <cachedir>/mallard-filetags.json by date and size) is below.
# lms-plugin/test/filetags.t holds the pure half.

use strict;
use Plugins::MallardHelper::Nested;
use Time::HiRes ();
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::Tags;
use Plugins::MallardHelper::Favourites;

our @ALBUM = qw(ROONALBUMTAG STYLE);
our @TRACK = qw(ROONTRACKTAG MOOD GROUPING TAGS);
use constant MAX_FIELDS => 20;

sub names {
	my $v = shift;
	my @raw = ref $v eq 'ARRAY' ? @$v : (defined $v && !ref $v ? split(/[\s,;]+/, "$v") : ());
	my (%seen, @out);
	for my $n (@raw) {
		next unless defined $n && !ref $n;
		my $u = uc "$n"; $u =~ s/^\s+|\s+$//g;
		next unless $u =~ /^[A-Z0-9][A-Z0-9_.:-]{0,39}$/;
		push @out, $u unless $seen{$u}++;
		last if @out >= MAX_FIELDS;
	}
	return \@out;
}

sub _on { my $v = shift; !(defined $v && (!$v || (!ref $v && "$v" eq 'false'))) }
sub enabledIn { my $s = shift; _on(ref $s eq 'HASH' ? $s->{fileTags} : undef) ? 1 : 0 }
sub albumFields { my $s = shift; ref $s eq 'HASH' && exists $s->{fileTagsAlbum} ? names($s->{fileTagsAlbum}) : [@ALBUM] }
sub trackFields { my $s = shift; ref $s eq 'HASH' && exists $s->{fileTagsTrack} ? names($s->{fileTagsTrack}) : [@TRACK] }

sub fieldsOf {
	my $s = shift;
	my %f = map { ($_ => 'track') } @{ trackFields($s) };
	$f{$_} = 'album' for @{ albumFields($s) };
	return \%f;
}

sub valuesOf {
	my ($tags, $field) = @_;
	return [] unless ref $tags eq 'HASH' && defined $field;
	my $want = uc $field;
	my (%seen, @out);
	for my $k (sort keys %$tags) {
		next unless uc($k) eq $want;
		my $v = $tags->{$k};
		for my $one (ref $v eq 'ARRAY' ? @$v : ($v)) {
			next unless defined $one && !ref $one;
			for my $part (split /;/, "$one") {
				my $c = Plugins::MallardHelper::Tags::clean($part);
				push @out, $c if length $c && !$seen{ lc $c }++;
			}
		}
	}
	return \@out;
}

sub readOf {
	my ($tags, $fields) = @_;
	my %out = (album => [], track => []);
	my %seen;
	for my $f (sort keys %{ $fields || {} }) {
		my $lv = $fields->{$f} eq 'album' ? 'album' : 'track';
		for my $v (@{ valuesOf($tags, $f) }) { push @{ $out{$lv} }, $v unless $seen{$lv}{ lc $v }++ }
	}
	return \%out;
}

sub _add { my ($list, $names) = @_; my %h = map { (lc $_ => 1) } @$list; for (@$names) { push @$list, $_ unless $h{ lc $_ }++ } }

sub fold {
	my ($ix, $albumTags, $trackTags, $listOf) = @_;
	my %recOf;   # a Lyrion album id → the record holding it (a merged set's every part)
	for my $r (@{ $ix->{records} || [] }) {
		my @ids = ref $r->{partIds} eq 'ARRAY' && @{ $r->{partIds} } ? @{ $r->{partIds} } : ($r->{id});
		for (@ids) { $recOf{"$_"} //= $r if defined $_ }
	}
	my (%albums, @aOrder);
	for my $aid (sort { $a <=> $b } grep { /^\d+$/ } keys %{ $albumTags || {} }) {
		my $rec = $recOf{$aid} or next;
		$rec = $ix->{byOffset}{ $rec->{versionOf} } || $rec if defined $rec->{versionOf} && $ix->{byOffset};
		my $key = Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle});
		next unless defined $key;
		unless ($albums{$key}) { $albums{$key} = { key => $key, title => $rec->{title} // '', artist => $rec->{subtitle} // '', tags => [] }; push @aOrder, $key }
		_add($albums{$key}{tags}, $albumTags->{$aid});
	}
	my (%want, %recs);   # the records whose tracks carry tags
	for my $tid (keys %{ $trackTags || {} }) {
		my $t = $trackTags->{$tid};
		my $rec = $recOf{ $t->{album} } or next;
		$recs{ $rec->{offset} } = $rec;
		$want{$tid} = $t->{tags};
	}
	my @tracks;
	for my $o (sort { $a <=> $b } keys %recs) {
		my $rec = $recs{$o};
		my $ak = Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle});
		next unless defined $ak;
		my @ids = ref $rec->{partIds} eq 'ARRAY' && @{ $rec->{partIds} } ? @{ $rec->{partIds} } : ($rec->{id});
		my @ts = map { @{ $listOf->($_) || [] } } @ids;
		my $keys = Plugins::MallardHelper::Tags::trackKeys($ak, [ map { $_->{title} } @ts ]);
		for my $i (0 .. $#ts) {
			my $tags = $want{ $ts[$i]{id} } or next;
			next unless length $keys->[$i];
			push @tracks, { key => $keys->[$i], title => $ts[$i]{title} // '', artist => $ts[$i]{artist} // '', album => $rec->{title} // '',
				albumArtist => $rec->{subtitle} // '', tags => [ @$tags ] };
		}
	}
	return { albums => [ map { $albums{$_} } @aOrder ], tracks => \@tracks };
}

sub merge {
	my ($doc, $file) = @_;
	my %spell;   # a name as the document already spells it
	for my $k (qw(albums artists tracks)) { for my $r (@{ $doc->{$k} || [] }) { $spell{ lc $_ } //= $_ for @{ $r->{tags} } } }
	my %out = (artists => $doc->{artists} || []);
	for my $k (qw(albums tracks)) {
		my @rows = map { +{ %$_, tags => [ @{ $_->{tags} } ] } } @{ $doc->{$k} || [] };
		my %at = map { ($rows[$_]{key} => $_) } 0 .. $#rows;
		for my $f (@{ ($file || {})->{$k} || [] }) {
			my @names = map { $spell{ lc $_ } //= $_ } @{ $f->{tags} };
			my $i = $at{ $f->{key} };
			unless (defined $i) { push @rows, { %$f, tags => [] }; $i = $at{ $f->{key} } = $#rows }
			_add($rows[$i]{tags}, \@names);
			$rows[$i]{file} = [ @names ];
		}
		$out{$k} = \@rows;
	}
	return \%out;
}

# ---- Lyrion ------------------------------------------------------------------------------------------------------------
use constant BATCH => 25;          # files read per step
use constant STEP => 0.05;         # seconds between steps
use constant AGAIN => 6 * 3600;    # a look every six hours besides each scan's end
use constant BUSY => 300;          # Lyrion scanning: looked at again this much later

my ($log, $dir, $cacheDirty, $running, $again, $gen, $cacheSig) = (undef, undef, 0, 0, 0, 0, '');
my (%cache, %albumTags, %trackTags);
my %state = (read => 0, files => 0, at => 0);

sub generation { $gen }
sub status { return +{ %state, busy => ($running ? 1 : 0), albums => 0 + keys %albumTags, tracks => 0 + keys %trackTags } }

sub _settings { my ($d) = Plugins::MallardHelper::Store::view('settings'); ref $d eq 'HASH' ? $d : {} }
sub _sig { my $f = fieldsOf(_settings()); join ',', map { "$_=$f->{$_}" } sort keys %$f }

sub _file { $dir ? File::Spec->catfile($dir, 'mallard-filetags.json') : undef }
sub _load {
	my $f = _file() or return;
	open(my $fh, '<', $f) or return;
	local $/; my $raw = <$fh>; close $fh;
	my $j = eval { JSON::XS->new->decode($raw) };
	if (ref $j eq 'HASH' && ref $j->{files} eq 'HASH') { %cache = %{ $j->{files} }; $cacheSig = $j->{sig} // '' }
}
sub _save {
	my $f = _file() or return;
	return unless $cacheDirty;
	if (open(my $fh, '>', "$f.tmp")) { print $fh JSON::XS->new->encode({ sig => $cacheSig, files => \%cache }); close $fh; rename "$f.tmp", $f }
	$cacheDirty = 0;
}

# The files' rows for [ix], made once per (generation, index).
my ($foldKey, $folded) = ('');
sub rowsFor {
	my $ix = shift;
	return { albums => [], tracks => [] } unless $ix && (%albumTags || %trackTags);
	my $k = $gen . '|' . ($ix->{builtAt} || 0);
	return $folded if $k eq $foldKey;
	my %lists;
	my %need = map { ($_->{album} => 1) } values %trackTags;
	if (%need) {
		my $dbh = eval { Slim::Schema->dbh };
		my @ids = grep { /^\d+$/ } keys %need;
		# a merged set's other parts are needed too (a track's key counts its place in the whole set)
		for my $r (@{ $ix->{records} || [] }) {
			next unless ref $r->{partIds} eq 'ARRAY' && grep { $need{$_} } @{ $r->{partIds} };
			push @ids, grep { /^\d+$/ && !$need{$_}++ } @{ $r->{partIds} };
		}
		if ($dbh && @ids) {
			my $rows = eval { $dbh->selectall_arrayref('SELECT id, album, title FROM tracks WHERE album IN (' . join(',', @ids)
				. ') ORDER BY album, disc, tracknum, titlesort') } || [];
			push @{ $lists{ $_->[1] } }, { id => $_->[0], title => $_->[2] } for @$rows;
		}
	}
	$folded = fold($ix, \%albumTags, \%trackTags, sub { $lists{ $_[0] } || [] });
	$foldKey = $k;
	return $folded;
}

# One look over every file of the library: read where its date or size moved, else from what was kept.
sub look {
	return if Plugins::MallardHelper::Nested::later(\&look);
	Slim::Utils::Timers::killTimers(undef, \&look);
	return $again = 1 if $running;
	unless (enabledIn(_settings())) {
		if (%albumTags || %trackTags) { %albumTags = %trackTags = (); $gen++ }
		return;
	}
	if (eval { Slim::Music::Import->stillScanning }) { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + BUSY, \&look); return }
	my $dbh = eval { Slim::Schema->dbh } or return;
	my $rows = eval { $dbh->selectall_arrayref("SELECT id, url, album, timestamp, filesize FROM tracks WHERE audio = 1 AND remote = 0 AND url LIKE 'file:%'") } || [];
	my $fields = fieldsOf(_settings());
	if (_sig() ne $cacheSig) { %cache = (); $cacheSig = _sig(); $cacheDirty = 1 }   # what was kept was read for other fields
	my (%a, %t, %seen);
	my $i = 0;
	$running = 1; @state{qw(read files)} = (0, 0 + @$rows);
	my $t0 = Time::HiRes::time();
	my $step; $step = sub {
		return if Plugins::MallardHelper::Nested::later($step);
		my ($n, $reads) = (0, 0);
		while ($i < @$rows && $reads < BATCH && $n < 2000) {
			my ($id, $url, $album, $ts, $size) = @{ $rows->[$i++] }; $n++;
			$seen{$url} = 1;
			my $c = $cache{$url};
			unless ($c && ($c->[0] // '') eq ($ts // '') && ($c->[1] // '') eq ($size // '')) {
				local $ENV{AUDIO_SCAN_NO_ARTWORK} = 1;
				my $tags = eval { Slim::Formats->readTags($url) } || {};
				my $got = readOf($tags, $fields);
				$c = $cache{$url} = [ $ts, $size, (@{ $got->{album} } || @{ $got->{track} } ? $got : ()) ];
				$cacheDirty = 1; $reads++; $state{read}++;
			}
			my $got = $c->[2] or next;
			_add($a{$album} ||= [], $got->{album}) if defined $album && @{ $got->{album} || [] };
			$t{$id} = { album => $album, tags => [ @{ $got->{track} } ] } if @{ $got->{track} || [] };
		}
		if ($i < @$rows) { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + STEP, $step); return }
		for (keys %cache) { next if $seen{$_}; delete $cache{$_}; $cacheDirty = 1 }
		my $canon = JSON::XS->new->canonical;
		if ($canon->encode([\%a, \%t]) ne $canon->encode([\%albumTags, \%trackTags])) { %albumTags = %a; %trackTags = %t; $gen++ }
		_save();
		$running = 0; $state{at} = time(); undef $step;
		Plugins::MallardHelper::Perf::job('File tags read', Time::HiRes::time() - $t0, "$state{read} of $state{files} files read");
		$log->info('mallard file tags: ' . (0 + keys %a) . ' albums, ' . (0 + keys %t) . " tracks, $state{read} files read") if $log;
		if ($again) { $again = 0; return look() }
		Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + AGAIN, \&look);
	};
	$step->();
}

# The settings changed: looked at again at once.
sub restart { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, \&look) }

sub init {
	$log = shift;
	require File::Spec; require JSON::XS; require Time::HiRes;
	my $base = eval { Slim::Utils::Prefs::preferences('server')->get('cachedir') };
	$dir = $base if defined $base && length $base && -d $base;
	_load();
	Slim::Control::Request::subscribe(sub { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 30, \&look) }, [['rescan'], ['done']]);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 45, \&look);
}

1;
