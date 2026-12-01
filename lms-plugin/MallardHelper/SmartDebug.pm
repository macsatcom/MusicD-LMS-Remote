package Plugins::MallardHelper::SmartDebug;

# WHY THE STRETCH PICK DID OR DID NOT HAPPEN, IN THE PLUGIN (bug-list item 70, Step 5) — lib/smartpicks-debug.js:
#   GET /mallard/api/smart-picks/debug            the graph half (seeds, hop 1, hop 2), every decision named
#   GET /mallard/api/smart-picks/debug?resolve=1  also the services' lookups for the first five usable (a menu walk each)
# It WRITES NOTHING (no pick, no "seen", no attempt) and holds TODAY'S OWN PICKS out of "shown recently": run straight
# after a build, it reports what that build saw. It shares the build's caches (SmartBuild.pm), misses included.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::SmartAlgo;
use Plugins::MallardHelper::SmartListen;
use Plugins::MallardHelper::SmartStore;

sub routes { ('smart-picks/debug' => \&_debug) }

sub _t { Plugins::MallardHelper::JS::truthy(@_) }

sub _debug {
	my ($q, $done) = @_;
	my $day = Plugins::MallardHelper::SmartBuild::dayKey();
	my ($first) = Slim::Player::Client::clients();
	my $pid = $first ? $first->id : '';
	my $resolve = $q->{resolve}; $resolve = $resolve->[0] if ref $resolve eq 'ARRAY';
	my $probe = defined $resolve && "$resolve" eq '1' && length $pid ? 1 : 0;
	my $fail = sub { $done->(500, { error => '' . shift }) };
	Plugins::MallardHelper::Index::ready(sub { eval {
		my $ix = shift || { records => [] };
		Plugins::MallardHelper::SmartBuild::hubSet(sub { eval {
			my $hubs = shift || {};
			my ($all) = Plugins::MallardHelper::SmartBuild::picksDoc();
			my $seen = Plugins::MallardHelper::SmartStore::seenSet($all, Plugins::MallardHelper::SmartBuild::_now());
			delete $seen->{ $_->{canon} } for grep { _t($_->{canon}) } @{ Plugins::MallardHelper::SmartStore::readDay($all, $day) };
			Plugins::MallardHelper::SmartBuild::libraryArtists($ix, sub { eval {
				my $sets = { library => shift, hubs => $hubs, blocked => Plugins::MallardHelper::SmartStore::blockedSet($all), seen => $seen };
				my $why = sub {
					my $c = shift;
					!_t($c) ? 'unnamed' : $sets->{library}{$c} ? 'already owned' : $sets->{hubs}{$c} ? 'world-famous' : $sets->{blocked}{$c} ? 'blocked' : $sets->{seen}{$c} ? 'shown recently' : undef;
				};
				my $tune = Plugins::MallardHelper::SmartBuild::tune();
				my ($plays) = Plugins::MallardHelper::Store::doc('plays');
				my $seeds = Plugins::MallardHelper::SmartListen::seeds($ix->{records}, ref $plays eq 'ARRAY' ? $plays : [], $hubs,
					Plugins::MallardHelper::SmartBuild::_now(), $tune, Plugins::MallardHelper::SmartAlgo::SEED_COUNT)->{seeds};
				my (@seedMbids, %seedName);
				Plugins::MallardHelper::SmartBuild::_each($seeds, sub {
					my ($s, $next) = @_;
					Plugins::MallardHelper::SmartBuild::artistMbid($s->{name}, sub { my $id = shift; if ($id) { push @seedMbids, $id; $seedName{$id} = $s->{name} } $next->() });
				}, sub { eval {
					my $graph = sub { eval {
						my $rows = shift;
						my $cands = Plugins::MallardHelper::SmartAlgo::collectSmartCandidates($rows, \%seedName);
						my $pool = Plugins::MallardHelper::SmartAlgo::diversifySmartCandidates(Plugins::MallardHelper::SmartAlgo::rankSmartCandidates(
							[ grep { !Plugins::MallardHelper::SmartAlgo::smartPickExcluded($_->{canon}, $sets) } @$cands ], $tune->{adventure}));
						splice @$pool, Plugins::MallardHelper::SmartAlgo::POOL_COUNT if @$pool > Plugins::MallardHelper::SmartAlgo::POOL_COUNT;
						my %near = %{ $sets->{library} };
						$near{ $_->{canon} } = 1 for grep { _t($_->{canon}) } @$seeds, @$cands;
						my @hop1 = grep { _t($_->{mbid}) } @$pool;
						splice @hop1, Plugins::MallardHelper::SmartAlgo::STRETCH_HOP1 if @hop1 > Plugins::MallardHelper::SmartAlgo::STRETCH_HOP1;
						my $answer = sub { eval {
							my $field = shift;
							my @roster = @$field; splice @roster, Plugins::MallardHelper::SmartAlgo::MAX_STRETCH_ROSTER if @roster > Plugins::MallardHelper::SmartAlgo::MAX_STRETCH_ROSTER;
							my ($probes, @stretch) = (0);
							Plugins::MallardHelper::SmartBuild::_each(\@roster, sub {
								my ($c, $next) = @_;
								my @via = @{ $c->{viaNames} || [] }; splice @via, 3 if @via > 3;
								my $row = { name => $c->{name}, referrers => 0 + @{ $c->{vias} || [] }, via => \@via, excluded => $why->($c->{canon}) };
								push @stretch, $row;
								return $next->() unless !defined $row->{excluded} && $probe && $probes < 5;
								$probes++;
								Plugins::MallardHelper::SmartBuild::resolveAlbum($c->{name}, $pid, sub { my $alb = shift; $row->{qobuz_album} = $alb ? $alb->{album} : undef; $next->() });
							}, sub {
								my @names = map { $_->{name} } @$seeds; splice @names, Plugins::MallardHelper::SmartAlgo::SEED_COUNT if @names > Plugins::MallardHelper::SmartAlgo::SEED_COUNT;
								$done->(200, { day => $day, last_attempt => Plugins::MallardHelper::SmartStore::attempted($all, $day),
									library_artists => 0 + keys %{ $sets->{library} }, seeds => \@names, seeds_with_an_mbid => 0 + @seedMbids,
									hop1_total => 0 + @$cands, hop1_after_exclusions => 0 + @$pool, hop1_expanded => [ map { $_->{name} } @hop1 ],
									hop2_field => 0 + @$field, hop2_usable => 0 + (grep { !defined $why->($_->{canon}) } @$field),
									exclusion_set_sizes => { library => 0 + keys %{ $sets->{library} }, hubs => 0 + keys %$hubs, blocked => 0 + keys %{ $sets->{blocked} }, seen => 0 + keys %$seen },
									qobuz_probed => ($probe ? \1 : \0), stretch_candidates => \@stretch });
							});
							1 } or $fail->($@) };
						return $answer->([]) unless @hop1;
						my %via = map { ($_->{mbid} => $_->{name}) } @hop1;
						Plugins::MallardHelper::SmartBuild::similarRows([ map { $_->{mbid} } @hop1 ], sub {
							$answer->(Plugins::MallardHelper::SmartAlgo::rankStretchCandidates(Plugins::MallardHelper::SmartAlgo::collectStretchCandidates(shift, \%via, \%near)));
						});
						1 } or $fail->($@) };
					return $graph->([]) unless @seedMbids;
					Plugins::MallardHelper::SmartBuild::similarRows(\@seedMbids, $graph);
					1 } or $fail->($@) });
				1 } or $fail->($@) });
			1 } or $fail->($@) });
		1 } or $fail->($@) });
}

1;
