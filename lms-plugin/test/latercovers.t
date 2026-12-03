#!/usr/bin/perl
# The built-in Listen Later's covers (LaterCovers.pm, item 130), against stand-ins for Lyrion's timer, the services and a
# real SQLite table shaped as Listen Later's: a row by id gets its service's cover; a row saved by names gets the album
# with the same title and artist (its version in brackets counts, the plugins' marks don't, a different year doesn't) and that album's id; a row
# that names nothing found is left alone; a cover already there is never replaced.
use strict;
use warnings;
use utf8;
use FindBin;
use DBI;
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (%covers, %found, @searched);
BEGIN {
	$INC{$_} = 1 for qw(Slim/Utils/Timers.pm Slim/Control/Request.pm Plugins/MallardHelper/ById.pm);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Utils::Timers; sub setTimer {} sub killTimers {}
package Slim::Control::Request; sub subscribe {}
package Plugins::MallardHelper::ById;
sub cover { my ($s, $id, $c, $cb) = @_; $cb->($covers{"$s:$id"}) }
sub searchAlbums { my ($s, $term, $n, $c, $cb) = @_; push @searched, "$s:$term"; $cb->($found{$term} || []) }
package Plugins::MallardHelper::ListenLater::DB;
my $dbh = DBI->connect('dbi:SQLite:dbname=:memory:', '', '', { RaiseError => 1, sqlite_unicode => 1 });
$dbh->do('CREATE TABLE albums (id INTEGER PRIMARY KEY, kind TEXT, source TEXT, artist TEXT, album_title TEXT, artwork TEXT, year TEXT, ref_json TEXT)');
sub dbh { $dbh }
sub get { my $r = $dbh->selectrow_hashref('SELECT * FROM albums WHERE id = ?', undef, shift) or return; $r->{ref} = JSON::PP::decode_json($r->{ref_json} || '{}'); $r }
sub refAlbumId { my $ref = $_[0]{ref} || {}; defined $ref->{album_id} ? "$ref->{album_id}" : '' }
sub setRefValue { my ($id, $k, $v) = @_; my $r = get($id); $r->{ref}{$k} = $v; $dbh->do('UPDATE albums SET ref_json = ? WHERE id = ?', undef, JSON::PP::encode_json($r->{ref}), $id) }
package main;
use JSON::PP;
require Plugins::MallardHelper::LaterCovers;
{ package Log; sub new { bless {}, shift } sub info {} sub warn {} }
Plugins::MallardHelper::LaterCovers::init(Log->new);

my $add = sub { my ($source, $artist, $title, $year, $ref, $art) = @_;
	$dbh->do('INSERT INTO albums (kind, source, artist, album_title, artwork, year, ref_json) VALUES (?,?,?,?,?,?,?)', undef,
		'album', $source, $artist, $title, $art, $year, encode_json($ref || {})); $dbh->last_insert_id('', '', 'albums', '') };
my $run = sub { my $id = shift; my $ok; Plugins::MallardHelper::LaterCovers::fill(Plugins::MallardHelper::ListenLater::DB::get($id), sub { $ok = shift }); $ok };
my $art = sub { $dbh->selectrow_array('SELECT artwork FROM albums WHERE id = ?', undef, shift) };

$covers{'qobuz:0886'} = 'https://static.qobuz.com/images/covers/86/0886_600.jpg';
my $byId = $add->('qobuz', 'Tool', '10,000 Days', 2006, { album_id => '0886' });
ok('a Qobuz row saved with its id gets that album\'s cover', $run->($byId) && $art->($byId) eq $covers{'qobuz:0886'});

$found{'DJ Plead Please'} = [
	{ id => '1', title => 'Please', artist => 'Pet Shop Boys', year => '1986', image => 'psb.jpg' },
	{ id => '2', title => 'Please', artist => 'DJ Plead', year => '2020', image => '' },
	{ id => '3', title => 'Please', artist => 'DJ Plead', year => '2020', image => 'plead.jpg' } ];
my $byName = $add->('tidal', 'DJ Plead', 'Please', '', { query => 'DJ Plead Please' });
my $filled = $run->($byName);
ok('a TIDAL row saved by names: that artist\'s album, the one with a cover (' . ($art->($byName) // 'none') . ')', $filled && $art->($byName) eq 'plead.jpg');
ok('…and its album id on the row, so it plays by id', Plugins::MallardHelper::ListenLater::DB::refAlbumId(Plugins::MallardHelper::ListenLater::DB::get($byName)) eq '3');
ok('asked of its own service, by artist and title (' . join(',', @searched) . ')', $searched[-1] eq 'tidal:DJ Plead Please');

$found{'Radiohead OK Computer'} = [ { id => '9', title => 'OK Computer', version => 'Remastered', artist => 'Radiohead', year => '1997', image => 'okc.jpg' } ];
my $version = $add->('qobuz', 'Radiohead', 'OK Computer (Remastered)', 1997);
ok('a title saved with the version in brackets is the same album, searched without it', $run->($version) && $art->($version) eq 'okc.jpg' && $searched[-1] eq 'qobuz:Radiohead OK Computer');

$found{'Peter Gabriel Peter Gabriel'} = [ { id => '5', title => 'Peter Gabriel', artist => 'Peter Gabriel', year => '1978', image => 'scratch.jpg' } ];
my $otherYear = $add->('qobuz', 'Peter Gabriel', 'Peter Gabriel', 1980);
ok('the same title in another year is another record: left alone', !$run->($otherYear) && !defined $art->($otherYear));

$found{'The Chats Get This In Ya'} = [ { id => '41', title => 'Get This In Ya', artist => 'The Chats', year => '2022', image => 'chats.jpg' } ];
my $marked = $add->('qobuz', 'The Chats', 'Get This In Ya (Hi-Res) [E]', 2022);
ok('the plugin\'s own marks on the saved title (" (Hi-Res)", " [E]") are not part of the album\'s name', $run->($marked) && $art->($marked) eq 'chats.jpg');
$found{'Mudvayne L.D. 50'} = [ { id => '42', title => 'L.D. 50', artist => 'Mudvayne', year => '2000', image => 'ld50.jpg' } ];
my $explicit = $add->('tidal', 'Mudvayne', 'L.D. 50 [E]', '');
ok('…TIDAL\'s " [E]" too', $run->($explicit) && $art->($explicit) eq 'ld50.jpg');
$found{'Wire Pink Flag'} = [ { id => '43', title => 'Pink Flag', version => '2006 Remastered Version', artist => 'Wire', year => '2006', released => '1977-11-01', image => 'pf.jpg' } ];
my $remaster = $add->('qobuz', 'Wire', 'Pink Flag  (2006 Remastered Version)', 1977);
ok('a remaster saved under the year it first came out is that release (Qobuz\'s first-release date)', $run->($remaster) && $art->($remaster) eq 'pf.jpg');

my $nothing = $add->('qobuz', 'Nobody', 'Nothing', '');
ok('nothing found: no cover, no id, never a guess', !$run->($nothing) && !defined $art->($nothing)
	&& Plugins::MallardHelper::ListenLater::DB::refAlbumId(Plugins::MallardHelper::ListenLater::DB::get($nothing)) eq '');

$covers{'qobuz:77'} = 'new.jpg';
my $has = $add->('qobuz', 'A', 'B', '', { album_id => '77' }, 'saved.jpg');
ok('a cover already there is never replaced', !$run->($has) && $art->($has) eq 'saved.jpg');

my $wanting = join ',', @{ Plugins::MallardHelper::LaterCovers::_wanting() };
ok("the pass asks only the rows still wanting a cover ($wanting)", $wanting eq "$otherYear,$nothing");

print "\n$pass/" . ($pass + $fail) . " Listen Later cover tests passed.\n";
exit($fail ? 1 : 0);
