package Plugins::MallardHelper::ApiBookmarks;

# THE LIBRARY'S BOOKMARKS, SERVED BY LYRION (bug-list item 82), in the server's shapes (lib/bookmark-routes.js):
#   GET  /mallard/api/bookmarks          { bookmarks: [{ id, name, view, at }], max }
#   POST /mallard/api/bookmarks          { id?, name, view } → { ok, bookmark }
#   POST /mallard/api/bookmarks/delete   { id } → { ok }
# Kept in the store's "bookmarks"; changes refused while a server mirrors the store (it keeps them then).

use strict;
use Plugins::MallardHelper::Bookmarks;
use Plugins::MallardHelper::Store;

sub routes { ('bookmarks' => \&_list) }
sub posts { ('bookmarks' => \&_put, 'bookmarks/delete' => \&_delete) }

sub _id { 'bm_' . _b36(int(time() * 1000)) . join('', map { (0 .. 9, 'a' .. 'z')[ int(rand(36)) ] } 1 .. 6) }
sub _b36 { my $n = shift; my $s = ''; do { $s = (0 .. 9, 'a' .. 'z')[ $n % 36 ] . $s; $n = int($n / 36) } while $n; $s }
sub rows { my ($d, $rev) = Plugins::MallardHelper::Store::doc('bookmarks'); (Plugins::MallardHelper::Bookmarks::rowsOf($d, \&_id, int(time() * 1000)), $rev) }

sub _list { my ($q, $done) = @_; my ($rows) = rows(); $done->(200, { bookmarks => $rows, max => 0 + Plugins::MallardHelper::Bookmarks::MAX }) }

sub _busy {
	my $done = shift;
	return 0 unless Plugins::MallardHelper::Store::mirrored();
	$done->(409, { error => 'The Mallard server keeps your bookmarks while it runs: change them there', server => \1 });
	return 1;
}

sub _put {
	my ($q, $done) = @_;
	my $name = defined $q->{name} && !ref $q->{name} ? "$q->{name}" : ''; $name =~ s/^\s+|\s+$//g;
	return $done->(400, { error => 'name required' }) unless length $name;
	return if _busy($done);
	my ($rows, $rev) = rows();
	my $r = Plugins::MallardHelper::Bookmarks::putRows($rows, $q, \&_id, int(time() * 1000));
	return $done->(409, { error => 'You can have at most ' . (0 + Plugins::MallardHelper::Bookmarks::MAX) . ' bookmarks' }) unless $r->{rec};
	defined Plugins::MallardHelper::Store::put('bookmarks', $r->{rows}, $rev) or return $done->(409, { error => 'Your bookmarks changed at the same moment: try again' });
	$done->(200, { ok => \1, bookmark => $r->{rec} });
}

sub _delete {
	my ($q, $done) = @_;
	my $id = $q->{id};
	return $done->(400, { error => 'id required' }) unless $id;
	return if _busy($done);
	my ($rows, $rev) = rows();
	my $kept = Plugins::MallardHelper::Bookmarks::removeRows($rows, $id) or return $done->(404, { error => 'Unknown bookmark' });
	defined Plugins::MallardHelper::Store::put('bookmarks', $kept, $rev) or return $done->(409, { error => 'Your bookmarks changed at the same moment: try again' });
	$done->(200, { ok => \1 });
}

1;
