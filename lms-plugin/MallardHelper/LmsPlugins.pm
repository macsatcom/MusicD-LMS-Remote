package Plugins::MallardHelper::LmsPlugins;

# LYRION'S PLUGINS, FROM INSIDE IT (bug-list item 70, Step 5) — what lib/lmsplugins.js reads off Lyrion's Settings → Plugins
# page and posts to it, done with the page's own functions (Slim/Web/Settings/Server/Plugins.pm _addInfo, ExtensionsManager,
# PluginDownloader, PluginManager), each row drawn as the page draws it and read as the server reads it (decode: the
# server's, held to it by lib/plugin-parity-apps.test.js).
# THE PAGE'S SIDE EFFECTS ARE NOT COPIED: drawn, Lyrion's page installs every update while auto-update is on and schedules
# the REMOVAL of every installed plugin missing from its install list (a hand-installed one, Mallard itself in a
# sandbox). Here only the plugin a request names is ever installed, updated or removed.

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::JS;

use constant WAIT_REPOS => 25;      # 9.0/9.1 may never call back on a broken repository
use constant WAIT_DOWNLOAD => 30;   # Plugins.pm MAX_DOWNLOAD_WAIT
use constant RISK_TTL => 365 * 24 * 3600;

my %waiting;   # name → the row downloaded, until Lyrion restarts (as the server's map)
my $n = 0;

# --- the server's reading (lib/lmsplugins.js) ---
sub decode {
	my $s = Plugins::MallardHelper::JS::str(shift // '');
	$s =~ s/<br\s*\/?>/\n/gi;
	$s =~ s/<[^>]+>//g;
	$s =~ s/&nbsp;/ /g; $s =~ s/&quot;/"/g; $s =~ s/&#39;|&#x27;/'/g; $s =~ s/&lt;/</g; $s =~ s/&gt;/>/g; $s =~ s/&amp;/&/g;
	$s =~ s/[ \t]+/ /g;
	return Plugins::MallardHelper::JS::trim($s);
}

# lib/apps.js rowImage, for a picture's address.
sub rowImage {
	my $s = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(shift // ''));
	return () unless length $s;
	if ($s =~ m{^/?imageproxy/([^/]+)/image}i) { my $u = $1; $u =~ s/%([0-9A-Fa-f]{2})/chr(hex $1)/ge; utf8::decode($u); $s = $u if $u =~ m{^https?://}i }
	if ($s =~ m{^https?://}i) { my $b = $s; utf8::encode($b); require MIME::Base64; $b = MIME::Base64::encode_base64($b, ''); $b =~ tr{+/}{-_}; $b =~ s/=+$//; return (image_key => "url-$b") }
	return $s =~ /^-/ ? () : (image_key => $s) if $s =~ /^-?[0-9]+$/ || $s =~ /^[0-9a-f]{8}$/i;
	$s =~ s{^/+}{};
	return (image_path => "/$s");
}

sub _html { my $s = shift // ''; $s =~ s/&/&amp;/g; $s =~ s/</&lt;/g; $s =~ s/>/&gt;/g; $s =~ s/"/&quot;/g; $s }
sub _resize { my $u = shift; my $f = eval { Slim::Web::Template::SkinManager::_resizeImage({ STASH => { webroot => '/' } }, 50, 50) }; $f ? $f->($u) : $u }

# One plugin as the page's pluginDetails block draws it, read back as the server reads it. [type]: enabled, disabled,
# safe, unsafe or update.
sub row {
	my ($p, $type) = @_;
	my $t = sub { my $v = shift; defined $v && length $v && $v ne '0' };   # Template Toolkit's truth
	my $title = defined $p->{title} ? "$p->{title}" : '';
	my $content = $t->($p->{error}) ? "<b>$p->{error}</b>" : ($type eq 'update' && $t->($p->{changes})) ? $p->{changes} : ($p->{desc} // '');
	$content =~ s/(\r?\n)/<br \/>$1/g;
	$content =~ s/^/    /mg;   # the page's pluginGroup block: indent(4)
	my ($error) = $content =~ /^\s*<b>([\s\S]*?)<\/b>/i;
	my $head = decode("&nbsp;$title (v" . ($p->{version} // '') . ($t->($p->{installations}) ? ' - <img>' . $p->{installations} : '') . ')');
	my ($tTitle, $tVersion) = $head =~ /^(.*?)\s*\(v([^ )-]+)/;
	my @links = (($t->($p->{settings}) ? '/' . $p->{settings} : ()), ($t->($p->{email}) ? "mailto:$p->{email}" : ()),
		($t->($p->{homepage}) || $t->($p->{link}) ? ($t->($p->{homepage}) ? $p->{homepage} : $p->{link}) : ()));
	my ($settings) = grep { !/^mailto:|^https?:/i } @links;
	my ($homepage) = grep { /^https?:/i } @links;
	my $creator = $t->($p->{creator}) ? $p->{creator} : $t->($p->{email}) ? $p->{email} : '';
	my $icon;
	unless ($p->{fallbackIcon}) {
		$icon = defined $p->{icon} ? "$p->{icon}" : '';
		$icon = "/$icon" unless $icon =~ /^http|^data:image/;
		$icon = decode(_resize($icon));
	}
	my $kind = $type eq 'update' ? undef : ($t->($p->{installType}) ? $p->{installType} : 'install');
	my $boxTitle = decode(_html($title));
	return { name => decode($p->{name}), title => (length $boxTitle ? $boxTitle : defined $tTitle ? $tTitle : length $head ? $head : decode($p->{name})),
		version => (defined $tVersion ? $tVersion : ''), desc => decode($content), error => (defined $error ? decode($error) : undef), icon => $icon,
		creator => decode($creator), homepage => (defined $homepage ? decode($homepage) : undef), settings => (defined $settings ? decode($settings) : undef), kind => $kind };
}

# lib/lmsplugins.js publicList.
sub publicList {
	my $page = shift;
	my %updates = map { ($_->{name} => 1) } @{ $page->{updates} };
	my $shape = sub {
		my ($p, $state) = @_;
		my %r = %$p; my $icon = delete $r{icon}; my $kind = delete $r{kind};
		my $builtIn = defined $kind && $kind eq 'manual';
		my @can = $state eq 'available' ? ('install') : $state eq 'enabled' ? ($builtIn ? 'disable' : 'remove') : ('enable');
		unshift @can, 'update' if $updates{ $p->{name} };
		return { %r, rowImage($icon // ''), state => $state, builtIn => ($builtIn ? \1 : \0), update => ($updates{ $p->{name} } ? \1 : \0), can => \@can, waiting => undef };
	};
	my %listed = map { ($_->{name} => 1) } @{ $page->{enabled} }, @{ $page->{disabled} };
	my @held = map { my $p = $waiting{$_}; +{ %{ $shape->($p, 'enabled') }, can => [],
		waiting => ($p->{action} eq 'update' ? 'Updated' : 'Installed') . (length($p->{version} // '') ? ' to ' . $p->{version} : '') . " \x{2014} LMS uses it once it restarts" } }
		grep { !$listed{$_} } sort keys %waiting;
	return { risk => ($page->{risk} ? \1 : \0), restart => ($page->{restart} ? \1 : \0), repos => $page->{repos},
		enabled => [ (map { $shape->($_, 'enabled') } @{ $page->{enabled} }), @held ], disabled => [ map { $shape->($_, 'disabled') } @{ $page->{disabled} } ],
		available => [ map { $shape->($_, 'available') } @{ $page->{available} } ], updates => [ map { $_->{name} } @{ $page->{updates} } ] };
}

# --- Lyrion ---
sub riskSupported { Slim::Web::Settings::Server::Plugins->can('PLUGIN_RISK_ACCEPTANCE_TTL') ? 1 : 0 }   # 9.2 and later
sub risk { riskSupported() && (Slim::Utils::Prefs::preferences('plugin.extensions')->get('pluginRiskAcceptedUntil') || 0) < time() ? 1 : 0 }
sub acceptRisk { Slim::Utils::Prefs::preferences('plugin.extensions')->set('pluginRiskAcceptedUntil', time() + RISK_TTL) if riskSupported() }
sub restartDue { (Slim::Utils::PluginManager->needsRestart ? 1 : 0) || (Slim::Utils::PluginDownloader->downloading ? 1 : 0) }
sub repos { [ @{ Slim::Utils::ExtensionsManager->repos() || [] } ] }

# Every repository's plugins, answered once (its own time-out: 9.0/9.1 can leave a broken one unanswered).
sub _repos {
	my $cb = shift;
	my ($answered, $key, %results) = (0, 'mallard-plugins-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $cb->(\%results) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + WAIT_REPOS, \&_late, $once);
	eval { Slim::Utils::ExtensionsManager::getAllPluginRepos({ details => 1, type => 'plugin',
		stepCb => sub { my ($res, $info, $weight) = @_; $results{ $info->{name} } = { title => $info->{title}, entries => [ map { +{ %$_ } } @{ $res || [] } ], weight => $weight || 1 } if @{ $res || [] } },
		cb => $once, onError => sub {} }); 1 } or $once->();
}
sub _late { my (undef, $done) = @_; $done->() }

# The page, after doing [act] ({ name, action }) to the one plugin it names: { risk, restart, repos, auto, updates, enabled,
# disabled, available } of rows. A download started waits (at most 30 s) before the answer, as Lyrion's page does.
sub page {
	my ($act, $cb) = @_;
	return $cb->({ risk => 1, restart => 0, repos => [], updates => [], enabled => [], disabled => [], available => [] }) if risk();
	my ($name, $action) = $act ? @$act{qw(name action)} : ('', '');
	if ($action eq 'enable' || $action eq 'disable') {
		Slim::Utils::PluginManager->${\($action eq 'enable' ? 'enablePlugin' : 'disablePlugin')}($name) if $act->{kind} eq 'manual';
		Slim::Utils::ExtensionsManager->${\($action eq 'enable' ? 'enablePlugin' : 'disablePlugin')}($name) if $act->{kind} eq 'install';
	}
	Slim::Utils::ExtensionsManager->enablePlugin($name) if $action eq 'install';
	Slim::Utils::ExtensionsManager->disablePlugin($name) if $action eq 'remove' && $act->{kind} eq 'install';
	_repos(sub {
		my $data = shift;
		my ($current, $active, $inactive, $hide) = Slim::Utils::ExtensionsManager::getCurrentPlugins();
		my @results = sort { $a->{weight} != $b->{weight} ? $a->{weight} <=> $b->{weight} : $a->{title} cmp $b->{title} } values %$data;
		my $actions = Slim::Utils::ExtensionsManager::findUpdates([ map { @{ $_->{entries} } } @results ], $current, 'plugin', 'info');
		my (@updates, $started);
		for my $plugin (sort keys %$actions) {
			my $e = $actions->{$plugin};
			if ($e->{action} eq 'install' && $e->{url} && $e->{sha}) {
				my $mine = $plugin eq $name && ((!defined $current->{$plugin} && ($action eq 'install' || $action eq 'enable')) || (defined $current->{$plugin} && $action eq 'update'));
				if ($mine) { Slim::Utils::PluginDownloader->install({ name => $plugin, url => $e->{url}, sha => lc $e->{sha} }); $started = { %{ $e->{info} || {} }, action => ($action eq 'update' ? 'update' : 'install') } }
				elsif (defined $current->{$plugin}) {
					my $info = { %{ $e->{info} || {} } };
					unless ($info->{icon}) { my ($c) = grep { $_->{name} eq $plugin } @$active; $info->{icon} = $c->{icon} if $c }
					push @updates, $info;
				}
				$hide->{$plugin} = 1;
			} elsif ($e->{action} eq 'uninstall' && $plugin eq $name && $action eq 'remove') {
				Slim::Utils::PluginDownloader->uninstall($plugin);
			}
		}
		my (%max, %lookup);
		for my $e (map { @{ $_->{entries} } } @results) {
			$max{ $e->{name} } = $e->{version} if !defined $max{ $e->{name} } || Slim::Utils::Versions->compareVersions($e->{version}, $max{ $e->{name} }) > 0;
			$lookup{ $e->{name} } = $e;
		}
		$_->{entries} = [ grep { !$hide->{ $_->{name} } && $max{ $_->{name} } eq $_->{version} } @{ $_->{entries} } ] for @results;
		my $prep = \&Slim::Web::Settings::Server::Plugins::prepareDetails;
		$prep->($active, {}, {}, 1, \%lookup); $prep->($inactive, {}, {}, undef, \%lookup); $prep->($_->{entries}, {}, {}, undef, \%lookup) for @results;
		my $byTitle = sub { [ map { $_->[0] } sort { $a->[1] cmp $b->[1] } map { [ $_, lc($_->{title} // '') ] } @{ shift() } ] };   # TT .sort('title')
		my %have = map { ($_->{name} => 1) } @$active, @$inactive;
		my $out = { risk => 0, repos => repos(),
			updates => [ map { row($_, 'update') } @{ $byTitle->(\@updates) } ],
			enabled => [ map { row($_, 'enabled') } @{ $byTitle->($active) } ], disabled => [ map { row($_, 'disabled') } @{ $byTitle->($inactive) } ],
			available => [ grep { !$have{ $_->{name} } } map { my $r = $_; map { +{ %{ row($_, $r->{weight} == 1 ? 'safe' : 'unsafe') }, repo => decode($r->{title}) } } @{ $byTitle->($r->{entries}) } } @results ] };
		$out->{restart} = restartDue();
		$waiting{ $started->{name} } = { %{ row($started, $started->{action} eq 'update' ? 'update' : 'safe') }, action => $started->{action} } if $started && $out->{restart};
		%waiting = () unless $out->{restart};
		return $cb->($out) unless Slim::Utils::PluginDownloader->downloading;
		my $until = Time::HiRes::time() + WAIT_DOWNLOAD;
		my $key = 'mallard-download-' . ++$n;
		my $check; $check = sub {
			return Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + 1, sub { $check->() }) if Slim::Utils::PluginDownloader->downloading && Time::HiRes::time() <= $until;
			undef $check;
			$cb->($out);
		};
		$check->();
	});
}

# Whether [name] waits for Lyrion's restart (downloaded).
sub waits { my $name = shift; exists $waiting{$name} ? 1 : 0 }

1;
