#!/usr/bin/perl
# A removed service's albums cleared from Lyrion's library (item 159; Leftovers.pm): only that service's tracks (its url
# prefixes), each through Lyrion's own deleted() as its importer would, a few a turn; refused while its plugin is there,
# while Lyrion scans, or for a service Mallard doesn't know; the index rebuilt after.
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
ok('the tracks asked for are that service\'s alone', $L->can('sql')->('tidal') eq "SELECT url FROM tracks WHERE url LIKE 'tidal:%' OR url LIKE 'wimp:%'");
ok('an unknown service has none (no SQL)', !defined $L->can('sql')->('spotty') && !defined $L->can('sql')->("x' OR 1=1 --"));

# ---- Lyrion, stood in --------------------------------------------------------------------------------------------
my ($can, $scanning, @deleted, @timers, $wiped, $qwiped, $rebuilt, @notified, @ready) = (0, 0);
my @db = ((map { "tidal://$_.flc" } 1 .. 30), 'wimp://31.flc', 'qobuz://9.flac', 'file:///music/a.flac');
{ no warnings qw(once redefine);
	*Slim::Control::Request::executeRequest = sub { my $cmd = $_[1]; return bless { can => $can }, 'Req' if $cmd->[0] eq 'can'; undef };
	*Req::getResult = sub { $_[0]{can} };
	*Slim::Control::Request::notifyFromArray = sub { push @notified, join ' ', @{ $_[1] } };
	*Slim::Music::Import::stillScanning = sub { $scanning };
	*Slim::Schema::dbh = sub { bless {}, 'Dbh' };
	*Dbh::selectcol_arrayref = sub { my $sql = $_[1]; my @p = $sql =~ /LIKE '([a-z]+:)%'/g; [ grep { my $u = $_; grep { index($u, $_) == 0 } @p } @db ] };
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
ok('and the answer says how many', $got && ${ $got->{ok} } && $got->{tracks} == 31);

print "\n$pass/" . ($pass + $fail) . " passed\n";
exit($fail ? 1 : 0);
