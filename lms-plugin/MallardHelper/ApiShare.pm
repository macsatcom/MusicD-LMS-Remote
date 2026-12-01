package Plugins::MallardHelper::ApiShare;

# PLAYLIST SHARES, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes (the MDRP1 format, Share.pm):
#   POST /mallard/api/share/encode   { name, annotation?, tracks | playlist_id }: the blob, its size, what was left out
#   POST /mallard/api/share/import   { blob }: what this library holds of it (albums), and what it doesn't
#   POST /mallard/api/share/save     { name, items }: a stored playlist made, each track found on its album by title
# A share describes MUSIC: no ids, offsets or image keys go into one. Import is album by album, in memory; the save is
# where Lyrion is asked, because a stored playlist is addressed by track url and nothing else can supply one.

use strict;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::ApiPlaylists;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Share;

sub routes { () }
sub posts { ('share/encode' => \&_encode, 'share/import' => \&_import, 'share/save' => \&_save) }

sub _str { my $v = shift; defined $v && !ref $v ? "$v" : '' }
sub _trim { my $s = shift; $s =~ s/^\s+|\s+$//g; $s }

sub _encode {
	my ($q, $done) = @_;
	my $name = _trim(_str($q->{name}));
	my $tracks = ref $q->{tracks} eq 'ARRAY' ? $q->{tracks} : undef;
	if (!$tracks && $q->{playlist_id}) {   # named: read here, where the metadata is better than a drawn row's
		my $r = eval { Slim::Control::Request::executeRequest(undef, ['playlists', 'tracks', 0, 1000, "playlist_id:$q->{playlist_id}", 'tags:' . Plugins::MallardHelper::Album::TRACK_TAGS]) };
		my $loop = ($r && ($r->getResult('playlisttracks_loop') || $r->getResult('playlist_tracks_loop') || $r->getResult('titles_loop'))) || [];
		$tracks = Plugins::MallardHelper::Share::playlistEntries([ map { Plugins::MallardHelper::Album::trackRecord($_) } @$loop ]);
	}
	return $done->(400, { error => 'tracks required' }) unless $tracks && @$tracks;
	return $done->(400, { error => "Too many entries \x{2014} " . Plugins::MallardHelper::Share::INPUT_MAX . ' at most' }) if @$tracks > Plugins::MallardHelper::Share::INPUT_MAX;
	my $built = Plugins::MallardHelper::Share::buildShareDoc({ name => $name, annotation => $q->{annotation} }, $tracks, Plugins::MallardHelper::Plugin::VERSION());
	return $done->(400, { error => 'None of those tracks had a title to share' }) unless $built->{track_count};
	my $blob = Plugins::MallardHelper::Share::encodeSharePayload($built->{doc});
	$done->(200, { blob => $blob, bytes => length $blob, track_count => $built->{track_count}, skipped => $built->{skipped}, truncated => $built->{truncated} });
}

sub _import {
	my ($q, $done) = @_;
	my $blob = $q->{blob};
	return $done->(400, { error => 'blob required' }) unless $blob;
	my $doc = eval { Plugins::MallardHelper::Share::decodeSharePayload($blob) };
	if (!$doc) { (my $m = $@) =~ s/\n$//; return $done->(400, { error => $m }) }   # written for the person holding the blob
	Plugins::MallardHelper::Index::ready(sub { $done->(200, Plugins::MallardHelper::Share::importAnswer(shift, $doc)) });
}

sub _save {
	my ($q, $done) = @_;
	my $name = _trim(_str($q->{name}));
	return $done->(400, { error => 'name required' }) unless length $name;
	my $items = $q->{items};
	return $done->(400, { error => 'items required' }) unless ref $items eq 'ARRAY' && @$items;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $recOf = sub { $ix->{byOffset}{ $_[0] } };
		# one read per DISTINCT album: a shared album usually arrives as a run of its tracks
		my %tracks = map { ($_->{offset} => (eval { Plugins::MallardHelper::Album::tracksFor($_) } || [])) } @{ Plugins::MallardHelper::Share::saveAlbums($items, $recOf) };
		my $got = Plugins::MallardHelper::Share::pickTracks($items, $recOf, sub { $tracks{ $_[0]{offset} } || [] });
		my $skipped = $got->{skipped};
		return $done->(409, { error => 'None of those tracks are still in the library' }) unless @{ $got->{picked} };
		my ($id, $created, $err) = Plugins::MallardHelper::ApiPlaylists::create($name);
		return $done->(500, { error => $err }) if $err;
		my $added = 0;
		for my $t (@{ $got->{picked} }) { Plugins::MallardHelper::ApiPlaylists::addUrl($id, $t->{url}) ? $added++ : $skipped++ }
		return $done->(500, { error => 'Could not add any of those tracks' }) unless $added;
		Plugins::MallardHelper::ApiPlaylists::forget($id);
		$done->(200, { ok => \1, playlist_id => "$id", created => ($created ? \1 : \0), name => $name, added => $added, skipped => $skipped });
	});
}

1;
