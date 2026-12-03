package Plugins::MallardHelper::ApiTags;

# MALLARD'S OWN TAGS, SERVED BY LYRION (bug-list item 83), in the server's shapes (lib/tag-routes.js):
#   GET  /mallard/api/tags                  { tags: [{ name, count }] }
#   GET  /mallard/api/tags/album?offset=N   { tags: [names], all: [{ name, count }] }
#   POST /mallard/api/tags/set              { offsets | view, add, remove } → { ok, count, tags } (view: a Library view's query)
#   POST /mallard/api/tags/rename           { from, to } → { ok, tags }
#   POST /mallard/api/tags/delete           { name } → { ok, tags }
# Kept in the store's "tags" ({ albums: [...] }, as the server's data/tags.json); changes refused while a server mirrors
# the store (it keeps them then). A copy that isn't its album's main tile is tagged as its main (the Library's tile).

use strict;
use Plugins::MallardHelper::Tags;
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Index;

sub routes { ('tags' => \&_list, 'tags/album' => \&_album) }
sub posts { ('tags/set' => \&_set, 'tags/rename' => \&_rename, 'tags/delete' => \&_delete) }

sub _rows { my ($d, $rev) = Plugins::MallardHelper::Store::doc('tags'); (Plugins::MallardHelper::Tags::rowsOf($d), $rev) }

# For the Library's Focus (Views::facetDefs): an album record's tags, from the shared read of the document (made once
# per revision), and that revision (the kept views are keyed by it).
my ($byRev, %byKey) = (-1);
sub revision { my (undef, $rev) = Plugins::MallardHelper::Store::view('tags'); $rev || 0 }
sub tagsFor {
	my ($d, $rev) = Plugins::MallardHelper::Store::view('tags');
	if (($rev || 0) != $byRev) { %byKey = map { $_->{key} => $_->{tags} } @{ Plugins::MallardHelper::Tags::rowsOf($d) }; $byRev = $rev || 0 }
	return sub { my $k = Plugins::MallardHelper::Favourites::keyFor($_[0]{title}, $_[0]{subtitle}); defined $k && $byKey{$k} ? $byKey{$k} : [] };
}

sub _main {
	my ($ix, $o) = @_;
	return undef unless defined $o && !ref $o && "$o" =~ /^-?\d+$/;
	my $rec = $ix->{byOffset}{ 0 + $o } or return undef;
	return defined $rec->{versionOf} ? ($ix->{byOffset}{ $rec->{versionOf} } || $rec) : $rec;
}

sub _list { my ($q, $done) = @_; my ($rows) = _rows(); $done->(200, { tags => Plugins::MallardHelper::Tags::listTags($rows) }) }

sub _album {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = _main($ix, $q->{offset}) or return $done->(404, { error => 'Unknown album' });
		my ($rows) = _rows();
		$done->(200, { tags => Plugins::MallardHelper::Tags::tagsOf($rows, Plugins::MallardHelper::Favourites::keyFor($rec->{title}, $rec->{subtitle})),
			all => Plugins::MallardHelper::Tags::listTags($rows) });
	});
}

sub _busy {
	my $done = shift;
	return 0 unless Plugins::MallardHelper::Store::mirrored();
	$done->(409, { error => 'The Mallard server keeps your tags while it runs: change them there', server => \1 });
	return 1;
}
sub _save {
	my ($rows, $rev, $done, $more) = @_;
	defined Plugins::MallardHelper::Store::put('tags', { albums => $rows }, $rev) or return $done->(409, { error => 'Your tags changed at the same moment: try again' });
	$done->(200, { ok => \1, %{ $more || {} }, tags => Plugins::MallardHelper::Tags::listTags($rows) });
}

sub _set {
	my ($q, $done) = @_;
	my $offsets = ref $q->{offsets} eq 'ARRAY' ? $q->{offsets} : defined $q->{offset} ? [ $q->{offset} ] : [];
	my $view = ref $q->{view} eq 'HASH' ? $q->{view} : undef;   # every album a Library view shows (an album grid's ⋯, item 155)
	return $done->(400, { error => 'offsets required' }) unless @$offsets || $view;
	return $done->(400, { error => 'add or remove required' })
		unless @{ Plugins::MallardHelper::Tags::nameList($q->{add}) } || @{ Plugins::MallardHelper::Tags::nameList($q->{remove}) };
	return if _busy($done);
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
		my ($rows, $rev) = _rows();
		_save(Plugins::MallardHelper::Tags::setTags($rows, \@items, $q->{add}, $q->{remove}), $rev, $done, { count => 0 + @items });
	});
}

sub _rename {
	my ($q, $done) = @_;
	return $done->(400, { error => 'from and to required' })
		unless length Plugins::MallardHelper::Tags::clean($q->{from}) && length Plugins::MallardHelper::Tags::clean($q->{to});
	return if _busy($done);
	my ($rows, $rev) = _rows();
	_save(Plugins::MallardHelper::Tags::renameTag($rows, $q->{from}, $q->{to}), $rev, $done);
}

sub _delete {
	my ($q, $done) = @_;
	return $done->(400, { error => 'name required' }) unless length Plugins::MallardHelper::Tags::clean($q->{name});
	return if _busy($done);
	my ($rows, $rev) = _rows();
	_save(Plugins::MallardHelper::Tags::removeTag($rows, $q->{name}), $rev, $done);
}

1;
