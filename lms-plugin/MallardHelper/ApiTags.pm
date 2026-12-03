package Plugins::MallardHelper::ApiTags;

# MALLARD'S OWN TAGS, SERVED BY LYRION (bug-list item 83), in the server's shapes (lib/tag-routes.js):
#   GET  /mallard/api/tags                  { tags: [{ name, count }] }
#   GET  /mallard/api/tags/album?offset=N   { tags: [names], all: [{ name, count }] }
#   POST /mallard/api/tags/set              { offsets | view, add, remove } → { ok, count, tags } (view: a Library view's query)
#   POST /mallard/api/tags/rename           { from, to } → { ok, tags }
#   POST /mallard/api/tags/delete           { name } → { ok, tags }
# ARTISTS AND TRACKS (item 156), as lib/tag-routes.js:
#   GET  /mallard/api/tags/artist?name=X    { tags, all }
#   GET  /mallard/api/tags/tracks?offset=N  { tracks: [[names] for each place], all }
#   POST /mallard/api/tags/set              … or { artists: [names] } or { tracks: [{ offset, index }] }
#   GET  /mallard/api/tags/page?name=X      { name, albums, album_count, artists, tracks, missing }
#   POST /mallard/api/tags/play             { name, from, one, kind, zone_or_output_id }
# Kept in the store's "tags" ({ albums, artists, tracks }, as the server's data/tags.json); changes refused while a server mirrors
# the store (it keeps them then). A copy that isn't its album's main tile is tagged as its main (the Library's tile).

use strict;
use Plugins::MallardHelper::Tags;
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::Views;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::FileTags;

sub routes { ('tags' => \&_list, 'tags/album' => \&_album, 'tags/artist' => \&_artist, 'tags/tracks' => \&_tracks, 'tags/page' => \&_page) }
sub posts { ('tags/set' => \&_set, 'tags/rename' => \&_rename, 'tags/delete' => \&_delete, 'tags/play' => \&_play) }

# What is READ is the stored document with the files' tags laid in (item 157, FileTags.pm); what is WRITTEN is the stored
# document alone (_stored): a file's tag is the file's, never kept in the store.
sub _stored { my ($d, $rev) = Plugins::MallardHelper::Store::doc('tags'); (Plugins::MallardHelper::Tags::docOf($d), $rev) }
my ($viewKey, $viewDoc) = ('');
sub view {
	my ($d, $rev) = Plugins::MallardHelper::Store::view('tags');
	my $ix = Plugins::MallardHelper::Index::current();
	my $key = revision();
	unless ($key eq $viewKey) {
		$viewDoc = Plugins::MallardHelper::FileTags::merge(Plugins::MallardHelper::Tags::docOf($d), Plugins::MallardHelper::FileTags::rowsFor($ix));
		$viewKey = $key;
	}
	return ($viewDoc, $rev);
}
sub _doc { view() }
sub _rows { my ($d, $rev) = view(); ($d->{albums}, $rev) }
sub _all { my ($d) = _doc(); Plugins::MallardHelper::Tags::listAll($d) }

# For the Library's Focus (Views::facetDefs): an album record's tags, from the shared read (made once per revision), and
# that revision (the kept views are keyed by it): the document's, the files' look and the index they were matched in.
my ($byRev, %byKey) = ('');
sub revision {
	my (undef, $rev) = Plugins::MallardHelper::Store::view('tags');
	my $ix = Plugins::MallardHelper::Index::current();
	return join '.', $rev || 0, Plugins::MallardHelper::FileTags::generation(), ($ix && Plugins::MallardHelper::FileTags::generation() ? $ix->{builtAt} || 0 : 0);
}
sub tagsFor {
	my ($d) = view();
	my $rev = revision();
	if ($rev ne $byRev) { %byKey = map { $_->{key} => $_->{tags} } @{ $d->{albums} }; $byRev = $rev }
	return sub { my $k = Plugins::MallardHelper::Favourites::keyFor($_[0]{title}, $_[0]{subtitle}); defined $k && $byKey{$k} ? $byKey{$k} : [] };
}

sub _main {
	my ($ix, $o) = @_;
	return undef unless defined $o && !ref $o && "$o" =~ /^-?\d+$/;
	my $rec = $ix->{byOffset}{ 0 + $o } or return undef;
	return defined $rec->{versionOf} ? ($ix->{byOffset}{ $rec->{versionOf} } || $rec) : $rec;
}

sub _list { my ($q, $done) = @_; Plugins::MallardHelper::Index::ready(sub { $done->(200, { tags => _all() }) }) }   # the files' tags are matched in the index

sub _album {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = _main($ix, $q->{offset}) or return $done->(404, { error => 'Unknown album' });
		my ($rows) = _rows();
		my $key = Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle});
		$done->(200, { tags => Plugins::MallardHelper::Tags::tagsOf($rows, $key), file => _fileOf($rows, $key), all => _all() });
	});
}

sub _busy {
	my $done = shift;
	return 0 unless Plugins::MallardHelper::Store::mirrored();
	$done->(409, { error => 'The Mallard server keeps your tags while it runs: change them there', server => \1 });
	return 1;
}
sub _save {
	my ($doc, $rev, $done, $more) = @_;
	defined Plugins::MallardHelper::Store::put('tags', $doc, $rev) or return $done->(409, { error => 'Your tags changed at the same moment: try again' });
	$done->(200, { ok => \1, %{ $more || {} }, tags => _all() });
}
# A tag only your files give can't be renamed or taken away here: the file says it (answered 409).
sub _fromFiles {
	my ($name, $done) = @_;
	my $n = lc Plugins::MallardHelper::Tags::clean($name);
	my ($d) = view();
	my ($stored) = _stored();
	my $inFiles = grep { _wears({ tags => $_->{file} || [] }, $n) } @{ $d->{albums} }, @{ $d->{tracks} };
	my $own = grep { _wears($_, $n) } @{ $stored->{albums} }, @{ $stored->{artists} }, @{ $stored->{tracks} };
	return 0 unless $inFiles && !$own;
	$done->(409, { error => 'That tag comes from your music files: change it in the files', file => \1 });
	return 1;
}
sub _kind {   # [items] tagged or untagged in [kind]
	my ($kind, $items, $q, $done) = @_;
	my ($d, $rev) = _stored();
	my $all = [ @{ $d->{albums} }, @{ $d->{artists} }, @{ $d->{tracks} } ];
	my $fn = $kind eq 'artists' ? \&Plugins::MallardHelper::Tags::setArtists : $kind eq 'tracks' ? \&Plugins::MallardHelper::Tags::setTracks : \&Plugins::MallardHelper::Tags::setTags;
	_save({ %$d, $kind => $fn->($d->{$kind}, $items, $q->{add}, $q->{remove}, $all) }, $rev, $done, { count => 0 + @$items });
}

# Every record by its album key (a copy by its own: its tracks are its own); kept per index.
sub _byKey {
	my $ix = shift;
	Plugins::MallardHelper::Search::tableOf('tagAlbumKey', $ix->{records}, sub {
		my %m; for my $r (@{ $_[0] }) { my $k = Plugins::MallardHelper::Favourites::keyFor($r->{title}, $r->{subtitle}); $m{$k} //= $r if defined $k } \%m });
}
# [rec]'s tracks, each with its place and its key.
sub _keyed {
	my $rec = shift;
	my $ts = Plugins::MallardHelper::Album::tracksFor($rec) || [];
	my $keys = Plugins::MallardHelper::Tags::trackKeys(Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle}), [ map { $_->{title} } @$ts ]);
	return [ map { +{ t => $ts->[$_], index => $_, key => $keys->[$_] } } 0 .. $#$ts ];
}
# The names [key]'s row has from the files (shown ticked and fixed in the apps' sheets).
sub _fileOf { my ($rows, $key) = @_; my ($r) = defined $key ? grep { $_->{key} eq $key } @$rows : (); [ @{ ($r && $r->{file}) || [] } ] }
sub _wears { my ($r, $n) = @_; (grep { lc $_ eq $n } @{ $r->{tags} }) ? 1 : 0 }
# The tracks tagged [name] the library has now, album by album as first tagged; and how many it hasn't.
sub _tagTracks {
	my ($ix, $name) = @_;
	my $n = lc Plugins::MallardHelper::Tags::clean($name);
	my ($d) = _doc();
	my $recs = _byKey($ix);
	my (%want, @order, $total);
	$total = 0;
	for my $r (@{ $d->{tracks} }) {
		next unless _wears($r, $n);
		$total++;
		my ($ak) = split /\x01/, $r->{key};
		push @order, $ak unless $want{$ak};
		$want{$ak}{ $r->{key} } = 1;
	}
	my @out;
	for my $ak (@order) {
		my $rec = $recs->{$ak} or next;
		for my $k (@{ _keyed($rec) }) {
			next unless $want{$ak}{ $k->{key} };
			my $t = $k->{t};
			push @out, { id => $t->{id}, offset => 0 + $rec->{offset}, index => 0 + $k->{index}, title => $t->{title} // '', artist => $t->{artist} || $rec->{subtitle} || '',
				album => $rec->{title} // '', image_key => $rec->{image_key} || undef,
				(defined $t->{duration} && $t->{duration} > 0 ? (length => 0 + $t->{duration}) : ()), _t => $t, _rec => $rec };
		}
	}
	return (\@out, $total - @out);
}
# What /tags/play [q] picks: the tag's tracks from its [from], or that one ([one]); each with its track and album (_t, _rec).
sub picked {
	my ($ix, $q) = @_;
	my $from = defined $q->{from} && !ref $q->{from} && "$q->{from}" =~ /^\d+$/ ? 0 + $q->{from} : 0;
	my ($tracks) = _tagTracks($ix, $q->{name});
	my @pick = @$tracks[ $from .. $#$tracks ];
	splice @pick, 1 if Plugins::MallardHelper::JS::truthy($q->{one}) && @pick;
	return \@pick;
}
# The tagged artists [name] wears, each with how many albums the library has of them and its first cover.
sub _tagArtists {
	my ($ix, $name) = @_;
	my $n = lc Plugins::MallardHelper::Tags::clean($name);
	my ($d) = _doc();
	my @rows = grep { _wears($_, $n) } @{ $d->{artists} };
	my %found = map { ($_->{key} => { count => 0, image => undef }) } @rows;
	for my $rec (@{ $ix->{shown} || $ix->{records} || [] }) {
		my %seen;
		for my $a (@{ $rec->{artistNames} || [] }) {
			my $k = Plugins::MallardHelper::Tags::artistKeyOf($a->{name});
			my $f = $found{$k} or next;
			next if $seen{$k}++;
			$f->{count}++;
			$f->{image} = $rec->{image_key} if !$f->{image} && $rec->{image_key};
		}
	}
	return [ sort { lc $a->{name} cmp lc $b->{name} } map { +{ name => $_->{name}, albumCount => 0 + $found{ $_->{key} }{count}, image_key => $found{ $_->{key} }{image} } } @rows ];
}

sub _artist {
	my ($q, $done) = @_;
	my $key = Plugins::MallardHelper::Tags::artistKeyOf($q->{name});
	return $done->(400, { error => 'name required' }) unless length $key;
	my ($d) = _doc();
	$done->(200, { tags => Plugins::MallardHelper::Tags::tagsOf($d->{artists}, $key), all => Plugins::MallardHelper::Tags::listAll($d) });
}

sub _tracks {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $o = $q->{offset};
		my $rec = defined $o && !ref $o && "$o" =~ /^-?\d+$/ ? $ix->{byOffset}{ 0 + $o } : undef;
		return $done->(404, { error => 'Unknown album' }) unless $rec;
		my ($d) = _doc();
		my $ks = _keyed($rec);
		$done->(200, { tracks => [ map { Plugins::MallardHelper::Tags::tagsOf($d->{tracks}, $_->{key}) } @$ks ],
			file => [ map { _fileOf($d->{tracks}, $_->{key}) } @$ks ], all => Plugins::MallardHelper::Tags::listAll($d) });
	});
}

sub _page {
	my ($q, $done) = @_;
	my $name = Plugins::MallardHelper::Tags::clean($q->{name});
	return $done->(400, { error => 'name required' }) unless length $name;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my ($known) = grep { lc $_->{name} eq lc $name } @{ _all() };
		my $as = $known ? $known->{name} : $name;
		my $albums = Plugins::MallardHelper::Views::libraryView($ix, { sort => 'album', dir => 'asc', tag => [ $as ] }, Plugins::MallardHelper::Api::_plays(), time() * 1000,
			\&Plugins::MallardHelper::ApiLabels::labelName, tagsFor()) || [];
		my @first = @$albums; splice @first, 200 if @first > 200;
		my ($tracks, $missing) = _tagTracks($ix, $name);
		delete @$_{qw(id _t _rec)} for @$tracks;
		$done->(200, { name => $as, albums => [ map { Plugins::MallardHelper::Views::albumOut($_) } @first ], album_count => 0 + @$albums,
			artists => _tagArtists($ix, $name), tracks => $tracks, missing => 0 + $missing });
	});
}

sub _play {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Api::_playing($q, $done, sub { length Plugins::MallardHelper::Tags::clean($q->{name}) ? 0 : ($done->(400, { error => 'name required' }), 1) }, sub {
		my ($ix, $client, $mode) = @_;
		my $pick = picked($ix, $q);
		return $done->(409, { error => 'None of those tracks is in the library now' }) unless @$pick;
		Plugins::MallardHelper::Album::playTracks($client, [ map { $_->{id} } @$pick ], $mode);
		$done->(200, { ok => \1, action => $q->{kind}, played => 0 + @$pick });
	});
}

sub _set {
	my ($q, $done) = @_;
	my $offsets = ref $q->{offsets} eq 'ARRAY' ? $q->{offsets} : defined $q->{offset} ? [ $q->{offset} ] : [];
	my $view = ref $q->{view} eq 'HASH' ? $q->{view} : undef;   # every album a Library view shows (an album grid's ⋯, item 155)
	my $artists = ref $q->{artists} eq 'ARRAY' && @{ $q->{artists} } ? $q->{artists} : undef;
	my $tracks = ref $q->{tracks} eq 'ARRAY' && @{ $q->{tracks} } ? $q->{tracks} : undef;
	return $done->(400, { error => 'offsets required' }) unless @$offsets || $view || $artists || $tracks;
	return $done->(400, { error => 'add or remove required' })
		unless @{ Plugins::MallardHelper::Tags::nameList($q->{add}) } || @{ Plugins::MallardHelper::Tags::nameList($q->{remove}) };
	return if _busy($done);
	if ($artists) {
		my (@items, %seen);
		for my $a (@$artists) {
			my $name = defined $a && !ref $a ? "$a" : '';
			$name =~ s/$Plugins::MallardHelper::JS::WS+/ /g; $name =~ s/^ +| +$//g;
			my $key = Plugins::MallardHelper::Tags::artistKeyOf($name);
			push @items, { key => $key, name => $name } if length $key && !$seen{$key}++;
		}
		return $done->(400, { error => 'artists required' }) unless @items;
		return _kind('artists', \@items, $q, $done);
	}
	if ($tracks) {
		return Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift;
			my (@items, %seen, %places, @order);
			for my $x (@$tracks) {
				next unless ref $x eq 'HASH' && defined $x->{offset} && !ref $x->{offset} && "$x->{offset}" =~ /^-?\d+$/
					&& defined $x->{index} && !ref $x->{index} && "$x->{index}" =~ /^\d+$/;
				push @order, 0 + $x->{offset} unless $places{ 0 + $x->{offset} };
				push @{ $places{ 0 + $x->{offset} } }, 0 + $x->{index};
			}
			for my $o (@order) {
				my $rec = $ix->{byOffset}{$o} or next;
				my $ks = _keyed($rec);
				for my $i (@{ $places{$o} }) {
					my $k = $ks->[$i] or next;
					next if !length $k->{key} || $seen{ $k->{key} }++;
					push @items, { key => $k->{key}, title => $k->{t}{title} // '', artist => $k->{t}{artist} // '', album => $rec->{title} // '', albumArtist => $rec->{subtitle} // '' };
				}
			}
			return $done->(404, { error => "Those tracks aren't in the library now" }) unless @items;
			_kind('tracks', \@items, $q, $done);
		});
	}
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		$offsets = [ map { $_->{offset} } @{ Plugins::MallardHelper::Views::libraryView($ix, $view, Plugins::MallardHelper::Api::_plays(), time() * 1000,
			\&Plugins::MallardHelper::ApiLabels::labelName, tagsFor()) || [] } ] if $view;
		my (@items, %seen);
		for my $o (@$offsets) {
			my $rec = _main($ix, $o) or next;
			my $key = Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle});
			next if !defined $key || $seen{$key}++;
			push @items, { key => $key, title => $rec->{title} // '', artist => $rec->{subtitle} // '' };
		}
		return $done->(404, { error => "Those albums aren't in the library now" }) unless @items;
		_kind('albums', \@items, $q, $done);
	});
}

sub _rename {
	my ($q, $done) = @_;
	return $done->(400, { error => 'from and to required' })
		unless length Plugins::MallardHelper::Tags::clean($q->{from}) && length Plugins::MallardHelper::Tags::clean($q->{to});
	return if _busy($done) || _fromFiles($q->{from}, $done);
	my ($d, $rev) = _stored();
	_save(Plugins::MallardHelper::Tags::renameAll($d, $q->{from}, $q->{to}), $rev, $done);
}

sub _delete {
	my ($q, $done) = @_;
	return $done->(400, { error => 'name required' }) unless length Plugins::MallardHelper::Tags::clean($q->{name});
	return if _busy($done) || _fromFiles($q->{name}, $done);
	my ($d, $rev) = _stored();
	_save(Plugins::MallardHelper::Tags::removeAll($d, $q->{name}), $rev, $done);
}

1;
