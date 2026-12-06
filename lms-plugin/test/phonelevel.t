#!/usr/bin/perl
# A phone player's volume from another device (item 260; PhoneLevel.pm): the phone's report says its own level (null when
# fixed), the zone shows it, and an /api/volume body becomes the phone's "volume" command with the level expected after it.
use strict;
use warnings;
use FindBin;
use JSON::PP ();

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }
BEGIN { unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh } }
require Plugins::MallardHelper::PhoneLevel;
my $L = 'Plugins::MallardHelper::PhoneLevel';

my $r = $L->can('reported')->({ ev => 'pos', volume => 30.4, muted => JSON::PP::false });
ok('a report with its level: 30, not muted', $r && $r->{level} == 30 && !$r->{muted});
$r = $L->can('reported')->({ volume => undef, muted => JSON::PP::true });
ok('null: a level that can\'t be changed (a fixed DAC), muted', $r && !defined $r->{level} && $r->{muted});
ok('no volume in the report: nothing said', !defined $L->can('reported')->({ ev => 'pos' }));
ok('out of range is held to 0–100', $L->can('reported')->({ volume => 140 })->{level} == 100);

my ($ev, $to) = $L->can('command')->({ value => '42.6' }, { level => 30 });
ok('a value: { volume, value 43 }, 43 after', $ev->{cmd} eq 'volume' && $ev->{value} == 43 && $to == 43);
($ev, $to) = $L->can('command')->({ relative => -5 }, { level => 30 });
ok('a step from a known level: relative -5, 25 after', $ev->{relative} == -5 && $to == 25);
($ev, $to) = $L->can('command')->({ relative => 5 }, undef);
ok('a step from an unknown level: sent, nothing expected', $ev->{relative} == 5 && !defined $to);
($ev) = $L->can('command')->({ mute => JSON::PP::true }, { level => 30 });
ok('mute', ${ $ev->{mute} } == 1);
ok('a bad body: nothing', !$L->can('command')->({ value => 'loud' }) && !$L->can('command')->({}));

my $o = $L->can('output')->({ level => 30, muted => 0 });
ok('the zone output\'s volume, as Lyrion\'s players show it', $o->{value} == 30 && $o->{max} == 100 && $o->{type} eq 'number');
ok('fixed or unknown: no slider', !defined $L->can('output')->({ level => undef }) && !defined $L->can('output')->(undef));
ok('a number in JSON, never text', JSON::PP->new->canonical->encode($o) =~ /"value":30\b/);

print "\n$pass/" . ($pass + $fail) . " phone volume tests passed.\n";
exit($fail ? 1 : 0);
