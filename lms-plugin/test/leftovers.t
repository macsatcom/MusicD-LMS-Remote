#!/usr/bin/perl
# A removed service's albums cleared from Lyrion's library (item 159; Leftovers.pm): only that service's tracks (its url
# prefixes), each through Lyrion's own deleted() as its importer would, a few a turn; then its albums and artists left
# with no track through Lyrion's own rescans (item 210: deleted() rescans an album only for a track it knows as audio, so
# the first Clear left albums no later Clear reached); refused while its plugin is there, while Lyrion scans, or for a
# service Mallard doesn't know; the index rebuilt after.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
require Plugins::MallardHelper::Leftovers;
my $L = 'Plugins::MallardHelper::Leftovers';

ok('TIDAL is tidal: and its older wimp:, Qobuz qobuz:', join(',', @{ $L->can('urls')->('tidal') }) eq 'tidal:,wimp:' && join(',', @{ $L->can('urls')->('qobuz') }) eq 'qobuz:');
ok('the tracks asked for are that service\'s alone', $L->can('sql')->('tidal') eq "SELECT url FROM tracks WHERE url LIKE 'tidal:%' OR url LIKE 'wimp:%' OR extid LIKE 'tidal:%' OR extid LIKE 'wimp:%'");
ok('an unknown service has none (no SQL)', !defined $L->can('sql')->('spotty') && !defined $L->can('sql')->("x' OR 1=1 --"));
ok('its albums by their extid', $L->can('idsSql')->('tidal', 'albums') eq "SELECT id FROM albums WHERE extid LIKE 'tidal:%' OR extid LIKE 'wimp:%'");
ok('its artists by their extid', $L->can('idsSql')->('qobuz', 'contributors') eq "SELECT id FROM contributors WHERE extid LIKE 'qobuz:%'");
ok('no other table, no unknown service', !defined $L->can('idsSql')->('tidal', 'tracks') && !defined $L->can('idsSql')->('spotty', 'albums'));

# ---- Lyrion, stood in --------------------------------------------------------------------------------------------
my ($can, $scanning, @deleted, @timers, $wiped, $qwiped, $rebuilt, @notified, @ready) = (0, 0);
my @db = ((map { "tidal://$_.flc" } 1 .. 30), 'wimp://31.flc', 'qobuz://9.flac', 'file:///music/a.flac');
# albums and artists by extid; an album's tracks are [kept] (deleted() as Lyrion's 'else' branch: the row alone, the album left)
my %albums = ((map { ("tidal:album:$_" => $_) } 1 .. 3), 'qobuz:album:9' => 9, 'local' => 10);
my %artists = ('tidal:artist:1' => 101, 'qobuz:artist:2' => 102);
my (%kept, @albumRescans, @artistRescans);
{ no warnings qw(once redefine);
	*Slim::Control::Request::executeRequest = sub { my $cmd = $_[1]; return bless { can => $can }, 'Req' if $cmd->[0] eq 'can'; undef };
	*Req::getResult = sub { $_[0]{can} };
	*Slim::Control::Request::notifyFromArray = sub { push @notified, join ' ', @{ $_[1] } };
	*Slim::Music::Import::stillScanning = sub { $scanning };
	*Slim::Schema::dbh = sub { bless {}, 'Dbh' };
	*Dbh::selectcol_arrayref = sub { my $sql = $_[1]; my @p = $sql =~ /LIKE '([a-z]+:)%'/g;
		my $by = sub { my $h = shift; [ map { $h->{$_} } sort grep { my $e = $_; grep { index($e, $_) == 0 } @p } keys %$h ] };
		return $by->(\%albums) if $sql =~ /FROM albums/;
		return $by->(\%artists) if $sql =~ /FROM contributors/;
		[ grep { my $u = $_; grep { index($u, $_) == 0 } @p } @db ] };
	*Slim::Schema::Album::rescan = sub { shift; push @albumRescans, [@_]; for my $id (@_) { delete $albums{$_} for grep { $albums{$_} == $id && !$kept{$id} } keys %albums } };
	*Slim::Schema::Contributor::rescan = sub { shift; push @artistRescans, [@{ $_[0] }]; for my $id (@{ $_[0] }) { delete $artists{$_} for grep { $artists{$_} == $id } keys %artists } };
	*Slim::Schema::wipeCaches = sub { $wiped++ };
	*Slim::Utils::Scanner::Local::deleted = sub { push @deleted, $_[0] };
	*Slim::Utils::Timers::setTimer = sub { push @timers, $_[2] };
	*Slim::Control::Queries::wipeCaches = sub { $qwiped++ };
	*Plugins::MallardHelper::Index::rebuild = sub { $rebuilt++ };
	*Plugins::MallardHelper::Index::ready = sub { push @ready, $_[0] };
}
my $got;
my $run = sub { $got = undef; $L->can('clear')->(@_, sub { $got = shift }); $got };

$can = 1; $run->('tidal');
ok('refused while TIDAL\'s plugin is there (' . ($got->{why} // '') . ')', $got->{error} eq 'installed' && $got->{why} =~ /^The TIDAL plugin/ && !@deleted);
$can = 0; $scanning = 1; $run->('tidal');
ok('refused while Lyrion scans', $got->{error} eq 'scanning' && !@deleted);
$scanning = 0; $run->('nope');
ok('refused for a service Mallard doesn\'t know', $got->{error} eq 'unknown' && !@deleted);

$run->('tidal');
ok('a few at a time, between Lyrion\'s other work', @deleted == 25 && @timers == 1 && !$got);
$run->('tidal');
ok('never twice at once', $got && $got->{error} eq 'busy');
$got = undef;
while (my $t = shift @timers) { $t->() }
ok('every TIDAL track removed through Lyrion\'s own deleted(), nothing else (' . (0 + @deleted) . ')',
	@deleted == 31 && !grep { !/^(tidal|wimp):/ } @deleted);
ok('then Lyrion\'s caches cleared (its album counts too), its library said changed, the index rebuilt', $wiped == 1 && $qwiped == 1 && $rebuilt == 1 && grep { $_ eq 'library changed 1' } @notified);
ok('answered only once the index is the new one', !$got && @ready == 1);
$_->() for @ready;
ok('and the answer says how many', $got && ${ $got->{ok} } && $got->{tracks} == 31 && $got->{albums} == 3);
ok('its albums left with no track removed by Lyrion\'s own rescan, never another service\'s or a file\'s',
	join(',', map { @$_ } @albumRescans) eq '1,2,3' && !grep { /^tidal/ } keys %albums && exists $albums{'qobuz:album:9'} && exists $albums{local});
ok('its artists too, through Lyrion\'s Contributor rescan', join(',', map { @$_ } @artistRescans) eq '101' && !exists $artists{'tidal:artist:1'} && exists $artists{'qobuz:artist:2'});

# the owner's case (item 210): the tracks went in an earlier Clear and its albums stayed, with none — Clear reaches them now
@db = ('qobuz://9.flac'); %albums = ((map { ("tidal:album:$_" => $_) } 11 .. 38), 'qobuz:album:9' => 9); @albumRescans = (); @ready = (); @deleted = ();
$run->('tidal'); $_->() for @ready;
ok('albums left with no tracks: all 28 taken out, though no track was (' . (0 + keys %albums) . ' left)', $got && $got->{tracks} == 0 && $got->{albums} == 28 && !grep { /^tidal/ } keys %albums);
# an album that still has a track (Lyrion's rescan keeps it): kept, and not counted
%albums = ('tidal:album:40' => 40); $kept{40} = 1; @ready = ();
$run->('tidal'); $_->() for @ready;
ok('an album with a track left is Lyrion\'s to keep', $got->{albums} == 0 && exists $albums{'tidal:album:40'});

print "\n$pass/" . ($pass + $fail) . " passed\n";
exit($fail ? 1 : 0);
