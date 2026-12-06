package Plugins::MallardHelper::PhoneLevel;

# A PHONE PLAYER'S VOLUME FROM ANOTHER DEVICE (owner, 6 Dec, item 260: "volume control from my Nothing phone's Android app
# doesn't control the FiiO R7 app's volume for the R7's internal DAC"). A phone's player is fixed at 100% in Lyrion and its
# volume is the phone's own (Android's media volume, or its USB DAC's level), so a slider on another device moved Lyrion's
# volume, which the phone never hears (the relay ignores audg), and the zone showed no volume at all. Now the phone says
# its level with every report (`volume` 0–100, null when it can't be changed; `muted`), /api/zone-state shows that level
# for its zone, and /api/volume for its zone is sent to the phone over its event channel ({ cmd: "volume", value |
# relative | mute }), which sets it — Mallard's PhoneRelay "volume" (core RelayCommand). Pure: Phones.pm keeps the level.
#   reported($report)         { level => 0–100 | undef (fixed), muted } when the report says it, else undef
#   command($q, $known)       ({ cmd => 'volume', … }, the level expected after it | undef) for an /api/volume body; () bad
#   output($known)            the zone output's volume object (lib/zonesview.js's shape), undef when fixed or unknown

use strict;

sub _num { my $v = shift; return defined $v && !ref $v && "$v" =~ /^\s*[-+]?(?:\d+\.?\d*|\.\d+)\s*$/ ? 0 + $v : undef }
sub _round { my $v = shift; my $r = $v < 0 ? -int(-$v + 0.5) : int($v + 0.5); return $r }
sub _true { my $v = shift; return ref $v ? ($$v ? 1 : 0) : ($v && "$v" ne 'false' ? 1 : 0) }

sub reported {
	my $r = shift;
	return undef unless ref $r eq 'HASH' && exists $r->{volume};
	my $n = _num($r->{volume});
	return { level => (defined $n ? _cap(_round($n)) : undef), muted => _true($r->{muted}) };
}

sub _cap { my $v = shift; $v < 0 ? 0 : $v > 100 ? 100 : $v }

sub command {
	my ($q, $known) = @_;
	my $was = $known && defined $known->{level} ? $known->{level} : undef;
	if (exists $q->{mute}) { return ({ cmd => 'volume', mute => (_true($q->{mute}) ? \1 : \0) }, $was) }
	if (exists $q->{value}) {
		my $n = _num($q->{value}); return () unless defined $n;
		my $to = _cap(_round($n));
		return ({ cmd => 'volume', value => 0 + $to }, $to);
	}
	if (exists $q->{relative}) {
		my $n = _num($q->{relative}); return () unless defined $n;
		my $d = _round($n);
		return ({ cmd => 'volume', relative => 0 + $d }, defined $was ? _cap($was + $d) : undef);
	}
	return ();
}

sub output {
	my $known = shift;
	return undef unless $known && defined $known->{level};
	return { value => 0 + $known->{level}, min => 0, max => 100, step => 1, soft_limit => 100, type => 'number' };
}

1;
