package Plugins::MallardHelper::ApiPlayers;

# THE PLAYER PANE AND THE LIBRARY'S RESCAN, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET  /mallard/api/lms/player/<id>/settings     everything the Player pane draws, in one answer
#   POST /mallard/api/lms/player/<id>/name | mode | power | dstm | sync     GET …/dstm
#   GET  /mallard/api/lms/player/<id>/pref/<name>   POST …/pref/<name> { value }
#   POST /mallard/api/lms/rescan { mode? }          new & changed; full | playlists | onlinelibrary (nothing else is sent)
#   POST /mallard/api/reindex                       the plugin's own index built again
# A read of a player Lyrion doesn't know answers what it can (nulls), as the server's did; a change to one is 404.

use strict;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Zones;
use Plugins::MallardHelper::Services;

# index.js PLAYER_SETTING_PREFS: no bass/treble (Lyrion stores defaults for every player; a probe can't tell)
my @PREFS = qw(transitionType transitionDuration transitionSmart replayGainMode remoteReplayGain digitalVolumeControl powerOnResume fadeInDuration
	syncPower syncVolume maintainSync maxBitrate packetLatency startDelay playDelay alarmsEnabled alarmDefaultVolume);
my %RESCAN = map { $_ => 1 } qw(full playlists onlinelibrary);

sub routes { () }
sub posts { ('lms/rescan' => \&_rescan, 'reindex' => \&_reindex) }
sub patterns {
	return (['GET', qr{^lms/player/([^/]+)/settings$}, \&_settings], ['POST', qr{^lms/player/([^/]+)/name$}, \&_name],
		['POST', qr{^lms/player/([^/]+)/mode$}, \&_mode], ['POST', qr{^lms/player/([^/]+)/power$}, \&_power],
		['GET', qr{^lms/player/([^/]+)/dstm$}, \&_dstmGet], ['POST', qr{^lms/player/([^/]+)/dstm$}, \&_dstmSet],
		['POST', qr{^lms/player/([^/]+)/sync$}, \&_sync], ['GET', qr{^lms/player/([^/]+)/pref/([^/]+)$}, \&_prefGet],
		['POST', qr{^lms/player/([^/]+)/pref/([^/]+)$}, \&_prefSet]);
}

sub _ask { my $r = eval { Slim::Control::Request::executeRequest(@_) }; $r && !$r->isStatusError ? $r : undef }
sub _client { my $id = shift; Slim::Player::Client::getClient($id) }
sub pref { my ($c, $name) = @_; my $r = $c && _ask($c, ['playerpref', $name, '?']) or return undef; Plugins::MallardHelper::Zones::prefOf($r->getResults || {}, $name) }

sub _settings {
	my ($q, $done, $id) = @_;
	my $c = _client($id);
	my $name = pref($c, 'playername');
	if (!$name) { my $r = $c && _ask($c, ['name', '?']); $name = $r ? $r->getResult('_value') : undef }
	my $p = $c && _ask($c, ['power', '?']);
	my ($sh, $rp) = map { $c && _ask($c, ['playlist', $_, '?']) } qw(shuffle repeat);
	my $g = _ask(undef, ['syncgroups', '?']);
	my $d = $c && _ask($c, ['dontstopthemusicsetting']);
	$done->(200, Plugins::MallardHelper::Zones::playerSettingsOut($id, {
		name => $name, power => ($p ? (Plugins::MallardHelper::Zones::_one($p->getResult('_power')) ? \1 : \0) : undef),
		modes => { shuffle => ($sh ? Plugins::MallardHelper::Rows::_num($sh->getResult('_shuffle')) : undef), repeat => ($rp ? Plugins::MallardHelper::Rows::_num($rp->getResult('_repeat')) : undef) },
		groups => ($g ? Plugins::MallardHelper::Zones::syncGroupsOf($g->getResults || {}) : []),
		dstm => ($d ? Plugins::MallardHelper::Zones::dstmOf($d->getResults || {}) : { options => [], current => undef }),
		prefs => { map { ($_ => pref($c, $_)) } @PREFS },
	}, Plugins::MallardHelper::ApiZones::players()));
}

# A change to [id]'s player: [then]($client) answers, or 404.
sub _change { my ($id, $done, $then) = @_; my $c = _client($id) or return $done->(404, { error => 'No such player' }); $then->($c) }

sub _name {
	my ($q, $done, $id) = @_;
	my $name = defined $q->{name} && !ref $q->{name} ? "$q->{name}" : ''; $name =~ s/^\s+|\s+$//g;
	return $done->(400, { error => 'name required' }) unless length $name;
	_change($id, $done, sub { _ask(shift, ['name', $name]); $done->(200, { ok => \1, name => $name }) });
}

sub _int { my $v = shift; my ($n) = ('' . ($v // '')) =~ /^\s*([-+]?\d+)/; defined $n ? 0 + $n : 0 }   # parseInt(v) || 0

sub _mode {
	my ($q, $done, $id) = @_;
	_change($id, $done, sub {
		my $c = shift;
		_ask($c, ['playlist', 'shuffle', '' . _int($q->{shuffle})]) if defined $q->{shuffle};
		_ask($c, ['playlist', 'repeat', '' . _int($q->{repeat})]) if defined $q->{repeat};
		$done->(200, { ok => \1 });
	});
}

sub _power { my ($q, $done, $id) = @_; _change($id, $done, sub { _ask(shift, ['power', $q->{on} ? '1' : '0']); $done->(200, { ok => \1 }) }) }

sub _dstmGet {
	my ($q, $done, $id) = @_;
	_change($id, $done, sub { my $d = _ask(shift, ['dontstopthemusicsetting']); $done->(200, Plugins::MallardHelper::Zones::dstmOf($d ? $d->getResults || {} : {})) });
}

sub _dstmSet {
	my ($q, $done, $id) = @_;
	_change($id, $done, sub { _ask(shift, ['playerpref', 'plugin.dontstopthemusic:provider', '' . ($q->{provider} || 0)]); $done->(200, { ok => \1 }) });
}

# [id] joins {with}'s group, or leaves it (with: null), as the server's route. Lyrion's sync is the ASKING player's group
# taking the other in (Commands.pm syncCommand), so with's player asks for [id] (item 214: [id] asked, and took with in).
sub _sync {
	my ($q, $done, $id) = @_;
	my $with = $q->{with};
	return _change($id, $done, sub { _ask(shift, ['sync', '-']); $done->(200, { ok => \1 }) }) unless $with;
	_change($id, $done, sub { _change($with, $done, sub { _ask(shift, ['sync', $id]); $done->(200, { ok => \1 }) }) });
}

sub _prefGet { my ($q, $done, $id, $name) = @_; $done->(200, { name => $name, value => pref(_client($id), $name) }) }

# The value as JavaScript's String() writes it (true is "true").
sub _jsString { my $v = shift; return 'null' unless defined $v; return $v ? 'true' : 'false' if ref $v; return "$v" }

sub _prefSet {
	my ($q, $done, $id, $name) = @_;
	return $done->(400, { error => 'value required' }) unless defined $q->{value};   # no value is not one (it wrote "undefined")
	_change($id, $done, sub { _ask(shift, ['playerpref', $name, _jsString($q->{value})]); $done->(200, { ok => \1 }) });
}

sub _rescan {
	my ($q, $done) = @_;
	my $mode = defined $q->{mode} && !ref $q->{mode} && $RESCAN{ $q->{mode} } ? $q->{mode} : undef;
	_ask(undef, Plugins::MallardHelper::Services::rescanCommand($mode));   # full = wipecache (item 160)
	$done->(200, { ok => \1 });
}

sub _reindex { Plugins::MallardHelper::Index::rebuild(); $_[1]->(200, { ok => \1 }) }

1;
