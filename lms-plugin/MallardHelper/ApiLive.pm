package Plugins::MallardHelper::ApiLive;

# DYNAMIC PLAYLISTS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET  /mallard/api/live-playlists              each with its four covers, total (what it delivers) and matched
#   POST /mallard/api/live-playlists              { id?, name, view, limit, order }: create, or update in place
#   POST /mallard/api/live-playlists/delete       { id }
#   GET  /mallard/api/live-playlist?id=&offset=&count=   its albums, paged (sliced to its limit first)
#   GET  /mallard/api/live-playlist/albums?id=&max=      every album's offset, for Play Now / Queue on the whole thing
# Kept in the store's "live-playlists"; changes refused while a server mirrors the store.

use strict;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::LivePlaylists;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Views;

sub routes { ('live-playlists' => \&_list, 'live-playlist' => \&_one, 'live-playlist/albums' => \&_offsets) }
sub posts { ('live-playlists' => \&_put, 'live-playlists/delete' => \&_delete) }

sub _id { 'lp_' . _b36(int(time() * 1000)) . join('', map { (0 .. 9, 'a' .. 'z')[ int(rand(36)) ] } 1 .. 6) }
sub _b36 { my $n = shift; my $s = ''; do { $s = (0 .. 9, 'a' .. 'z')[ $n % 36 ] . $s; $n = int($n / 36) } while $n; $s }
sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _int { my ($v, $d) = @_; my ($n) = ('' . ($v // '')) =~ /^\s*([-+]?\d+)/; defined $n && $n ? 0 + $n : $d }   # parseInt(v) || d
sub _plays { my ($p) = Plugins::MallardHelper::Store::doc('plays'); ref $p eq 'ARRAY' ? $p : [] }

sub rows { my ($d, $rev) = Plugins::MallardHelper::Store::doc('live-playlists'); (Plugins::MallardHelper::LivePlaylists::rowsOf($d, \&_id, int(time() * 1000)), $rev) }

# [rec]'s albums in its own order, through the Library's view.
sub albumsOf {
	my ($ix, $rec) = @_;
	my $view = eval { Plugins::MallardHelper::Views::libraryView($ix, $rec->{view}, _plays(), time() * 1000, \&Plugins::MallardHelper::ApiLabels::labelName, Plugins::MallardHelper::ApiTags::tagsFor()) } || [];
	return Plugins::MallardHelper::LivePlaylists::ordered($view, $rec);
}

sub _list {
	my ($q, $done) = @_;
	my ($rows) = rows();
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		$done->(200, { playlists => [ map { Plugins::MallardHelper::LivePlaylists::summaryOf($_, albumsOf($ix, $_)) } @$rows ], max => 0 + Plugins::MallardHelper::LivePlaylists::MAX });   # 0 +: the constant was used as text in a message (JSON::XS)
	});
}

sub _busy {
	my $done = shift;
	return 0 unless Plugins::MallardHelper::Store::mirrored();
	$done->(409, { error => 'The Mallard server keeps your Dynamic Playlists while it runs: change them there', server => \1 });
	return 1;
}

sub _put {
	my ($q, $done) = @_;
	my $name = defined $q->{name} && !ref $q->{name} ? "$q->{name}" : ''; $name =~ s/^\s+|\s+$//g;
	return $done->(400, { error => 'name required' }) unless length $name;
	return if _busy($done);
	my ($rows, $rev) = rows();
	my $r = Plugins::MallardHelper::LivePlaylists::putRows($rows, $q, \&_id, int(time() * 1000));
	return $done->(409, { error => 'You can have at most ' . Plugins::MallardHelper::LivePlaylists::MAX . ' Live Playlists' }) unless $r->{rec};
	defined Plugins::MallardHelper::Store::put('live-playlists', $r->{rows}, $rev) or return $done->(409, { error => 'Your playlists changed at the same moment: try again' });
	Plugins::MallardHelper::Index::ready(sub { $done->(200, { ok => \1, playlist => Plugins::MallardHelper::LivePlaylists::summaryOf($r->{rec}, albumsOf(shift, $r->{rec})) }) });
}

sub _delete {
	my ($q, $done) = @_;
	my $id = $q->{id};
	return $done->(400, { error => 'id required' }) unless $id;
	return if _busy($done);
	my ($rows, $rev) = rows();
	my @kept = grep { $_->{id} ne "$id" } @$rows;
	return $done->(404, { error => 'Unknown playlist' }) if @kept == @$rows;
	defined Plugins::MallardHelper::Store::put('live-playlists', \@kept, $rev) or return $done->(409, { error => 'Your playlists changed at the same moment: try again' });
	$done->(200, { ok => \1 });
}

sub _get { my $id = _q(shift); my ($rows) = rows(); my ($rec) = grep { defined $id && $_->{id} eq "$id" } @$rows; $rec }

sub _one {
	my ($q, $done) = @_;
	my $rec = _get($q->{id}) or return $done->(404, { error => 'Unknown playlist' });
	Plugins::MallardHelper::Index::ready(sub {
		my $matched = albumsOf(shift, $rec);
		my @view = @$matched; splice @view, $rec->{limit} if @view > $rec->{limit};   # the count scrolled is the count that plays
		my $total = @view;
		my $offset = _int(_q($q->{offset}), 0); $offset = 0 if $offset < 0; $offset = $total if $offset > $total;
		my $count = _int(_q($q->{count}), 60); $count = 1 if $count < 1; $count = 200 if $count > 200;
		my $end = $offset + $count - 1; $end = $total - 1 if $end > $total - 1;
		$done->(200, { id => $rec->{id}, name => $rec->{name}, view => Plugins::MallardHelper::LivePlaylists::viewOut($rec->{view}), limit => $rec->{limit}, order => $rec->{order}, total => $total,
			matched => 0 + @$matched, offset => $offset, albums => [ map { Plugins::MallardHelper::Views::albumOut($_) } @view[$offset .. $end] ] });
	});
}

sub _offsets {
	my ($q, $done) = @_;
	my $rec = _get($q->{id}) or return $done->(404, { error => 'Unknown playlist' });
	my $asked = _int(_q($q->{max}) // '200', 200); $asked = 1 if $asked < 1; $asked = 500 if $asked > 500;
	my $max = $asked < $rec->{limit} ? $asked : $rec->{limit};
	Plugins::MallardHelper::Index::ready(sub {
		my $view = albumsOf(shift, $rec);
		my $total = @$view < $rec->{limit} ? 0 + @$view : 0 + $rec->{limit};
		my @head = @$view; splice @head, $max if @head > $max;
		$done->(200, { total => $total, matched => 0 + @$view, truncated => ($total > $max ? \1 : \0), offsets => [ map { 0 + $_->{offset} } @head ] });
	});
}

1;
