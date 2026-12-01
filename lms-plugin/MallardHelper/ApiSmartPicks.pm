package Plugins::MallardHelper::ApiSmartPicks;

# SMART PICKS, SERVED BY LYRION (bug-list item 70, Step 5) — the cards' actions, as the server's lib/smartsources.js routes:
#   POST /mallard/api/smart-picks/play   { artist, album, service?, url?, kind: play_now|queue, zone_or_output_id }
#   POST /mallard/api/smart-picks/add    { artist, album, service?, url? }   → { ok, artist, album, service, said }
#   POST /mallard/api/smart-picks/later  { artist, album, service?, url?, list? } → { ok, list, said }
# Each finds the pick again on its own service (SmartSources.pm): by its id through the helper first, else its menus.
# The day's picks, Tune, Why and the build come with Step 5's last part.

use strict;
use utf8;
use Plugins::MallardHelper::SmartSources;

sub posts { ('smart-picks/play' => \&_play, 'smart-picks/add' => \&_add, 'smart-picks/later' => \&_later) }

sub _player { Plugins::MallardHelper::ApiApps::player(@_) }
sub _name { Plugins::MallardHelper::SmartSources::nameOf(@_) }
sub _gone { "Couldn\x{2019}t find that album on " . _name(shift) . ' any more' }
# A failure as the server answers one: its own status and words, else 502 "<Service> didn't answer".
sub _fail { my ($done, $service, $status, $err) = @_; $status ? $done->($status, { error => $err }) : $done->(502, { error => _name($service) . " didn\x{2019}t answer" }) }

sub _play {
	my ($q, $done) = @_;
	my $p = Plugins::MallardHelper::SmartSources::pickOf($q);
	my $kind = defined $q->{kind} && !ref $q->{kind} && $q->{kind} eq 'queue' ? 'queue' : 'play_now';
	return $done->(400, { error => 'artist and album required' }) unless length $p->{artist} && length $p->{album};
	my ($pid, $zone) = (_player(), _player($q->{zone_or_output_id}));
	return $done->(503, { error => 'No player available' }) unless length $pid;
	my $ok = sub { $done->(200, { ok => \1, artist => $p->{artist}, album => $p->{album}, kind => $kind, service => shift }) };
	Plugins::MallardHelper::SmartSources::byId($pid, $p, sub {
		my $id = shift;
		my $menus = sub {
			Plugins::MallardHelper::SmartSources::find($pid, $p->{artist}, $p->{album}, $p->{service}, sub {
				my ($hit, $err) = @_;
				return _fail($done, $p->{service}) if !$hit && defined $err;
				my $action = $hit && ($kind eq 'queue' ? ($hit->{row}{add} || $hit->{row}{play}) : $hit->{row}{play});
				return $done->(404, { error => _gone($p->{service}) }) unless $hit && $action;
				if ($hit->{service} eq 'qobuz') {
					return Plugins::MallardHelper::ApiQobuz::run(Slim::Player::Client::getClient($zone), $action, sub { $_[0] ? $ok->('qobuz') : _fail($done, 'qobuz') });
				}
				my $act = Plugins::MallardHelper::ApiApps::_lookup($action) or return _fail($done, $hit->{service}, 410, "That menu has expired \x{2014} open it again");
				Plugins::MallardHelper::ApiApps::run($act, $zone, 0, Plugins::MallardHelper::Apps::DEFAULT_COUNT, sub { my ($v, $status, $e) = @_; $v ? $ok->($hit->{service}) : _fail($done, $hit->{service}, $status, $e) });
			});
		};
		return $menus->() unless defined $id;
		Plugins::MallardHelper::SmartSources::helperPlay($p->{service}, $id, $kind eq 'queue' ? 'add' : 'play', $zone, sub { shift ? $ok->($p->{service}) : $menus->() });
	});
}

sub _add {
	my ($q, $done) = @_;
	my $p = Plugins::MallardHelper::SmartSources::pickOf($q);
	return $done->(400, { error => 'artist and album required' }) unless length $p->{artist} && length $p->{album};
	my $pid = _player();
	return $done->(503, { error => 'No player available' }) unless length $pid;
	my $ok = sub { my $s = shift; $done->(200, { ok => \1, artist => $p->{artist}, album => $p->{album}, service => $s, said => 'Added to your ' . _name($s) . ' library' }) };
	Plugins::MallardHelper::SmartSources::byId($pid, $p, sub {
		my $id = shift;
		my $menus = sub {
			Plugins::MallardHelper::SmartSources::find($pid, $p->{artist}, $p->{album}, $p->{service}, sub {
				my ($hit, $err) = @_;
				return _fail($done, $p->{service}) if !$hit && defined $err;
				return $done->(404, { error => _gone($p->{service}) }) unless $hit;
				Plugins::MallardHelper::SmartSources::keep($pid, $hit, sub { my ($status, $e) = @_; return _fail($done, $p->{service}, $status, $e) if $status || defined $e; $ok->($hit->{service}) });
			});
		};
		return $menus->() unless defined $id;
		Plugins::MallardHelper::SmartSources::helperKeep($p->{service}, $id, $pid, sub { shift ? $ok->($p->{service}) : $menus->() });
	});
}

sub _later {
	my ($q, $done) = @_;
	my $p = Plugins::MallardHelper::SmartSources::pickOf($q);
	my $list = defined $q->{list} && !ref $q->{list} && $q->{list} eq 'wishlist' ? 'wishlist' : 'later';
	return $done->(400, { error => 'artist and album required' }) unless length $p->{artist} && length $p->{album};
	Plugins::MallardHelper::SmartSources::later($p, $list, sub {
		my ($status, $e) = @_;
		return _fail($done, 'Listen Later', $status, $e) if $status || defined $e;
		$done->(200, { ok => \1, list => $list, said => 'Added to ' . ($list eq 'wishlist' ? 'Wish List' : 'Listen Later') });
	});
}

1;
